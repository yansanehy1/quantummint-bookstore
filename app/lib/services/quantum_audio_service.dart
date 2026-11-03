import 'dart:async';
import 'dart:convert';
import 'package:just_audio/just_audio.dart';
import 'package:http/http.dart' as http;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class QuantumAudioService {
  final AudioPlayer _player = AudioPlayer();
  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  
  String? _currentBookId;
  int _accumulatedSeconds = 0;
  int _lastPositionSeconds = 0;
  StreamSubscription<Duration>? _positionSubscription;

  // Initialize the player with DRM-protected HLS stream
  Future<void> loadBook(String bookId, String hlsUrl) async {
    _currentBookId = bookId;
    _accumulatedSeconds = 0;
    _lastPositionSeconds = 0;

    // Retrieve the user's JWT token for DRM key authorization
    String? token = await _storage.read(key: 'jwt_token');

    try {
      // Load the HLS stream. The headers are automatically sent when 
      // the player requests the .m3u8 playlist AND the enc.key file.
      final audioSource = AudioSource.uri(
        Uri.parse(hlsUrl),
        headers: {'Authorization': 'Bearer $token'},
      );

      await _player.setAudioSource(audioSource);
      _startHeartbeatTracker();
      
    } catch (e) {
      print("Error loading DRM audio: $e");
    }
  }

  void play() => _player.play();
  void pause() => _player.pause();

  // Tracks ACTUAL playback time, ignoring system clock manipulation
  void _startHeartbeatTracker() {
    _positionSubscription?.cancel();
    
    _positionSubscription = _player.positionStream.listen((position) {
      if (!_player.playing) return; // Only count when actively playing

      int currentSeconds = position.inSeconds;
      
      // Calculate delta to handle seeking/scrubbing safely
      if (currentSeconds > _lastPositionSeconds) {
        int delta = currentSeconds - _lastPositionSeconds;
        // Ignore massive jumps (user scrubbing forward)
        if (delta < 5) { 
          _accumulatedSeconds += delta;
        }
      }
      _lastPositionSeconds = currentSeconds;

      // Trigger Heartbeat every 60 seconds of actual listening
      if (_accumulatedSeconds >= 60) {
        _accumulatedSeconds = 0; // Reset counter
        _sendHeartbeatApi();
      }
    });
  }

  Future<void> _sendHeartbeatApi() async {
    if (_currentBookId == null) return;

    String? token = await _storage.read(key: 'jwt_token');
    
    try {
      final response = await http.post(
        Uri.parse('https://api.quantummint.net/v1/player/heartbeat'),
        headers: {
          'Authorization': 'Bearer $token',
          'Content-Type': 'application/json',
        },
        body: jsonEncode({
          'book_id': _currentBookId,
          'seconds_listened': 60,
        }),
      );

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (data['action'] == 'pause_insufficient_funds') {
          _player.pause();
          // TODO: Trigger UI Event/Provider to show "Top Up Wallet" Modal
          print("Insufficient funds. Playback paused.");
        }
      } else if (response.statusCode == 402) {
        _player.pause();
      }
    } catch (e) {
      print("Heartbeat network error: $e");
      // If offline, logic should switch to Escrow tracking here
    }
  }

  void dispose() {
    _positionSubscription?.cancel();
    _player.dispose();
  }
}
