import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../utils/config.dart';
import '../utils/offline_db_helper.dart';

/// Sync service for offline escrow. Operates on a per-book basis, never
/// aborting subsequent books if one fails (to prevent permanently losing
/// escrow refunds after a partial failure).
class EscrowSyncService {
  final FlutterSecureStorage _storage = const FlutterSecureStorage();

  // Call this when the app starts to listen for network changes
  void initializeSyncListener() {
    Connectivity().onConnectivityChanged.listen((ConnectivityResult result) {
      if (result == ConnectivityResult.mobile || result == ConnectivityResult.wifi) {
        _syncOfflineData();
      }
    });
  }

  /// Converts seconds listened into billable minutes using a rounded-up-to-the-minute
  /// strategy for the MINIMUM value only. Previously `ceil()` was used, which
  /// billed 1 second as 1 minute (overcharging users). Now:
  ///   - 0 seconds: 0.0 minutes (skipped)
  ///   - 1..<60 seconds: 1.0 minute (minimum billable unit)
  ///   - >= 60 seconds: exact minute count as (seconds / 60), rounded half-up to 0.01 precision.
  /// This keeps a minimum 1-minute charge for short listens but removes the per-call
  /// overcharging on longer sessions.
  static double toBillableMinutes(int seconds) {
    if (seconds <= 0) return 0.0;
    if (seconds < 60) return 1.0;
    // Round to nearest hundredth of a minute (1/100 of a minute = 0.6 seconds precision)
    final exact = seconds / 60.0;
    return (exact * 100).roundToDouble() / 100;
  }

  Future<void> _syncOfflineData() async {
    final logs = await OfflineDbHelper.instance.getPendingLogs();
    if (logs.isEmpty) return;

    // Aggregate seconds by book_id
    Map<String, int> aggregatedData = {};
    for (var log in logs) {
      String bookId = log['book_id'].toString();
      int seconds = log['seconds_listened'] as int? ?? 0;
      aggregatedData[bookId] = (aggregatedData[bookId] ?? 0) + seconds;
    }

    String? token = await _storage.read(key: 'jwt_token');
    if (token == null || token.isEmpty) {
      // No auth yet — cannot sync. Will try again on next network event.
      return;
    }

    int succeeded = 0;
    int failed = 0;

    // Send aggregated data to the backend — PER BOOK, continue on failures.
    for (var entry in aggregatedData.entries) {
      final bookId = entry.key;
      final seconds = entry.value;
      final billedMinutes = toBillableMinutes(seconds);

      try {
        final response = await http.post(
          Uri.parse('${Config.apiBaseUrl}/player/escrow/sync'),
          headers: {
            'Authorization': 'Bearer $token',
            'Content-Type': 'application/json',
          },
          body: jsonEncode({
            'book_id': bookId,
            'seconds_listened': seconds,
            'actual_minutes_listened': billedMinutes,
          }),
        );

        if (response.statusCode >= 200 && response.statusCode < 300) {
          await OfflineDbHelper.instance.removeLogsForBook(bookId);
          succeeded++;
        } else {
          failed++;
          // Continue to the next book.
        }
      } catch (e) {
        failed++;
        // CONTINUE — never abort all books because one network call threw.
      }
    }

    print("Offline escrow sync complete: $succeeded books ok, $failed books failed.");
  }
}
