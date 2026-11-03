import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart';

class OfflineDbHelper {
  static final OfflineDbHelper instance = OfflineDbHelper._init();
  static Database? _database;

  OfflineDbHelper._init();

  Future<Database> get database async {
    if (_database != null) return _database!;
    _database = await _initDB('quantummint_offline.db');
    return _database!;
  }

  Future<Database> _initDB(String filePath) async {
    final dbPath = await getDatabasesPath();
    final path = join(dbPath, filePath);

    return await openDatabase(path, version: 1, onCreate: _createDB);
  }

  Future _createDB(Database db, int version) async {
    // Create table to store offline listening logs
    await db.execute('''
      CREATE TABLE offline_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        book_id TEXT NOT NULL,
        seconds_listened INTEGER NOT NULL,
        timestamp TEXT NOT NULL
      )
    ''');
  }

  // Add seconds to the local log when offline
  Future<void> logOfflineListening(String bookId, int seconds) async {
    final db = await instance.database;
    await db.insert('offline_logs', {
      'book_id': bookId,
      'seconds_listened': seconds,
      'timestamp': DateTime.now().toIso8601String(),
    });
  }

  // Fetch all pending logs
  Future<List<Map<String, dynamic>>> getPendingLogs() async {
    final db = await instance.database;
    return await db.query('offline_logs');
  }

  /// Removes only rows that belong to the specified [bookId] — used when that
  /// book's escrow sync succeeds, preserving other books' rows that may not
  /// have synced yet. Previously `clearLogs()` was used after sync which
  /// deleted all rows even when some books had failed to sync.
  Future<int> removeLogsForBook(String bookId) async {
    final db = await instance.database;
    return await db.delete(
      'offline_logs',
      where: 'book_id = ?',
      whereArgs: [bookId],
    );
  }

  /// Clears ALL logs. Avoid this; prefer [removeLogsForBook] to prevent
  /// permanently deleting the escrow log for books that failed to sync.
  Future<void> clearLogs() async {
    final db = await instance.database;
    await db.delete('offline_logs');
  }
}
