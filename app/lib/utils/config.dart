/// Central runtime configuration for the QuantumMint mobile application.
///
/// NOTE: This is a default/development config. For production builds, pass the
/// API base URL in via compile-time environment variables (e.g.
/// `--dart-define=QUANTUMMINT_API_BASE=https://api.quantummint.net/v1`) so the
/// binary does not need to be patched per environment.
class Config {
  static const String _envBaseUrl = String.fromEnvironment(
    'QUANTUMMINT_API_BASE',
    defaultValue: 'https://api.quantummint.net/v1',
  );

  /// Trailing slash is normalized away so callers can safely do
  /// `'${Config.apiBaseUrl}/player/escrow/sync'`.
  static String get apiBaseUrl {
    final u = _envBaseUrl;
    return u.endsWith('/') ? u.substring(0, u.length - 1) : u;
  }
}
