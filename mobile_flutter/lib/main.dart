import 'dart:convert';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart' show defaultTargetPlatform, kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:http/http.dart' as http;
import 'package:sign_in_with_apple/sign_in_with_apple.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';
import 'web_live_frame.dart';

const String kTrimixLiveUrl = 'https://trimix-production.up.railway.app';
const String kTrimixWebGoogleClientId =
    '3357726680-6he2hok3m45vlfm7g8jqju2haei721ss.apps.googleusercontent.com';
const String kTrimixIosGoogleClientId =
    '3357726680-79e5vktnui4ul6pitd0i0vvteefjrn84.apps.googleusercontent.com';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Color(0xFFFCF8FA),
      statusBarIconBrightness: Brightness.dark,
      statusBarBrightness: Brightness.light,
    ),
  );
  runApp(const TrimixApp());
}

class TrimixApp extends StatelessWidget {
  final Locale? previewLocale;
  final TransitionBuilder? previewBuilder;
  final bool disableWebView;

  const TrimixApp({
    super.key,
    this.previewLocale,
    this.previewBuilder,
    this.disableWebView = false,
  });

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Trimix',
      debugShowCheckedModeBanner: false,
      locale: previewLocale,
      builder: previewBuilder,
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: const Color(0xFFEC4899),
        scaffoldBackgroundColor: const Color(0xFFFCF8FA),
      ),
      home: TrimixLiveShell(disableWebView: disableWebView),
    );
  }
}

class TrimixLiveShell extends StatefulWidget {
  final bool disableWebView;

  const TrimixLiveShell({super.key, this.disableWebView = false});

  @override
  State<TrimixLiveShell> createState() => _TrimixLiveShellState();
}

class _TrimixLiveShellState extends State<TrimixLiveShell> {
  WebViewController? _controller;
  double _progress = 0.0;
  bool _hasError = false;
  String _errorMessage = '';
  bool _initialLoadDone = false;
  int _webReloadKey = 1;

  bool get _isMobileNative =>
      !kIsWeb &&
      !widget.disableWebView &&
      (defaultTargetPlatform == TargetPlatform.iOS ||
          defaultTargetPlatform == TargetPlatform.android);

  @override
  void initState() {
    super.initState();
    if (_isMobileNative) {
      _initWebView();
    }
  }

  Future<void> _sendAuthResultToWeb(Map<String, dynamic> payload) async {
    final ctrl = _controller;
    if (ctrl == null) return;
    final encoded = jsonEncode(payload);
    final js = '''
      (function(p){
        if (typeof window.__trimixNativeAuthResult === 'function') {
          window.__trimixNativeAuthResult(p);
        } else if (p && p.ok && p.token) {
          try { localStorage.setItem('trimix_token', p.token); } catch(e) {}
          location.reload();
        } else {
          var el = document.getElementById('authMsg');
          if (el) el.textContent = (p && p.error) || 'No se pudo iniciar sesión.';
        }
      })($encoded);
    ''';
    try {
      await ctrl.runJavaScript(js);
    } catch (_) {}
  }

  Future<void> _handleNativeAuthMessage(JavaScriptMessage message) async {
    final action = message.message.trim().toLowerCase();
    if (action == 'google') {
      await _runNativeGoogleSignIn();
    } else if (action == 'apple') {
      await _runNativeAppleSignIn();
    }
  }

  Future<void> _runNativeGoogleSignIn() async {
    try {
      final isIos = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
      final gs = GoogleSignIn(
        scopes: const ['email', 'profile'],
        clientId: isIos ? kTrimixIosGoogleClientId : null,
        serverClientId: kTrimixWebGoogleClientId,
      );
      final account = await gs.signIn();
      if (account == null) {
        await _sendAuthResultToWeb({
          'ok': false,
          'error': 'Inicio de sesión con Google cancelado.',
        });
        return;
      }
      final auth = await account.authentication;
      final hasId = auth.idToken != null && auth.idToken!.isNotEmpty;
      final hasAccess = auth.accessToken != null && auth.accessToken!.isNotEmpty;
      if (!hasId && !hasAccess) {
        await _sendAuthResultToWeb({
          'ok': false,
          'error': 'Google no entregó credenciales válidas.',
        });
        return;
      }

      var resp = await http
          .post(
            Uri.parse('$kTrimixLiveUrl/api/auth/google'),
            headers: const {'Content-Type': 'application/json'},
            body: jsonEncode({
              if (hasId) 'idToken': auth.idToken,
              if (hasAccess) 'accessToken': auth.accessToken,
            }),
          )
          .timeout(const Duration(seconds: 15));
      var data = jsonDecode(resp.body) as Map<String, dynamic>;

      if (resp.statusCode == 401 && hasAccess) {
        resp = await http
            .post(
              Uri.parse('$kTrimixLiveUrl/api/auth/google'),
              headers: const {'Content-Type': 'application/json'},
              body: jsonEncode({'accessToken': auth.accessToken}),
            )
            .timeout(const Duration(seconds: 15));
        data = jsonDecode(resp.body) as Map<String, dynamic>;
      }

      if (resp.statusCode < 400 && data['ok'] == true && data['token'] != null) {
        await _sendAuthResultToWeb({'ok': true, 'token': data['token']});
      } else {
        await _sendAuthResultToWeb({
          'ok': false,
          'error': (data['error'] ?? 'No se pudo validar tu cuenta de Google.').toString(),
        });
      }
    } catch (e) {
      await _sendAuthResultToWeb({
        'ok': false,
        'error': 'Error al iniciar sesión con Google: $e',
      });
    }
  }

  Future<void> _runNativeAppleSignIn() async {
    try {
      final cred = await SignInWithApple.getAppleIDCredential(
        scopes: [
          AppleIDAuthorizationScopes.email,
          AppleIDAuthorizationScopes.fullName,
        ],
      );
      final idToken = cred.identityToken ?? '';
      if (idToken.isEmpty) {
        await _sendAuthResultToWeb({
          'ok': false,
          'error': 'Apple no entregó credenciales válidas.',
        });
        return;
      }
      final resp = await http
          .post(
            Uri.parse('$kTrimixLiveUrl/api/auth/apple'),
            headers: const {'Content-Type': 'application/json'},
            body: jsonEncode({
              'identityToken': idToken,
              if (cred.givenName != null) 'givenName': cred.givenName,
              if (cred.familyName != null) 'familyName': cred.familyName,
              if (cred.email != null) 'email': cred.email,
            }),
          )
          .timeout(const Duration(seconds: 15));
      final data = jsonDecode(resp.body) as Map<String, dynamic>;
      if (resp.statusCode < 400 && data['ok'] == true && data['token'] != null) {
        await _sendAuthResultToWeb({'ok': true, 'token': data['token']});
      } else {
        await _sendAuthResultToWeb({
          'ok': false,
          'error': (data['error'] ?? 'No se pudo validar tu cuenta de Apple.').toString(),
        });
      }
    } on SignInWithAppleAuthorizationException catch (e) {
      if (e.code == AuthorizationErrorCode.canceled) {
        await _sendAuthResultToWeb({
          'ok': false,
          'error': 'Inicio de sesión con Apple cancelado.',
        });
      } else {
        await _sendAuthResultToWeb({
          'ok': false,
          'error':
              'Apple Sign-In requiere la versión de App Store (membresía Apple Developer). Usa "Continuar con Google" o tu correo para ingresar ahora.',
        });
      }
    } catch (e) {
      await _sendAuthResultToWeb({
        'ok': false,
        'error': 'No se pudo iniciar sesión con Apple: $e',
      });
    }
  }

  void _initWebView() {
    late final PlatformWebViewControllerCreationParams params;
    if (WebViewPlatform.instance is WebKitWebViewPlatform) {
      params = WebKitWebViewControllerCreationParams(
        allowsInlineMediaPlayback: true,
        mediaTypesRequiringUserAction: const <PlaybackMediaTypes>{},
      );
    } else {
      params = const PlatformWebViewControllerCreationParams();
    }

    final controller = WebViewController.fromPlatformCreationParams(params);

    controller
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFFFCF8FA))
      ..addJavaScriptChannel(
        'TrimixNativeAuth',
        onMessageReceived: _handleNativeAuthMessage,
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (int progress) {
            if (!mounted) return;
            setState(() {
              _progress = progress / 100.0;
              if (progress >= 90) _initialLoadDone = true;
            });
          },
          onPageStarted: (String url) {
            if (!mounted) return;
            setState(() {
              _hasError = false;
              _errorMessage = '';
            });
          },
          onPageFinished: (String url) {
            if (!mounted) return;
            setState(() {
              _progress = 1.0;
              _initialLoadDone = true;
            });
          },
          onWebResourceError: (WebResourceError error) {
            if (error.isForMainFrame == false) return;
            if (!mounted) return;
            setState(() {
              _hasError = true;
              _errorMessage = error.description;
              _initialLoadDone = true;
            });
          },
          onNavigationRequest: (NavigationRequest request) {
            final uri = Uri.tryParse(request.url);
            if (uri == null) return NavigationDecision.navigate;

            final host = uri.host.toLowerCase();
            final isInternal = host.contains('trimix-production.up.railway.app') ||
                host.contains('trimix.cl') ||
                host.contains('facebook.com') ||
                host.contains('fbcdn.net') ||
                host.contains('instagram.com') ||
                host.contains('appleid.apple.com') ||
                host.contains('mercadopago') ||
                host.contains('mercadolibre');

            if (uri.scheme == 'http' || uri.scheme == 'https') {
              if (isInternal) {
                return NavigationDecision.navigate;
              }
              launchUrl(uri, mode: LaunchMode.externalApplication);
              return NavigationDecision.prevent;
            }

            launchUrl(uri, mode: LaunchMode.externalApplication);
            return NavigationDecision.prevent;
          },
        ),
      )
      ..loadRequest(Uri.parse(kTrimixLiveUrl));

    if (controller.platform is WebKitWebViewController) {
      final wk = controller.platform as WebKitWebViewController;
      wk.setAllowsBackForwardNavigationGestures(true);
    } else if (controller.platform is AndroidWebViewController) {
      final android = controller.platform as AndroidWebViewController;
      android.setMediaPlaybackRequiresUserGesture(false);
      // Habilita carga nativa de PDFs (múltiples), logos e imágenes de referencia en Android
      android.setOnShowFileSelector((FileSelectorParams params) async {
        try {
          final accept = params.acceptTypes.join(',').toLowerCase();
          final allowMulti = params.mode == FileSelectorMode.openMultiple;
          FileType type = FileType.any;
          List<String>? exts;
          if (accept.contains('pdf') && !accept.contains('image')) {
            type = FileType.custom;
            exts = const ['pdf'];
          } else if (accept.contains('image') && !accept.contains('pdf')) {
            type = FileType.image;
          }
          final result = await FilePicker.platform.pickFiles(
            type: type,
            allowedExtensions: exts,
            allowMultiple: allowMulti,
          );
          if (result == null) return <String>[];
          return result.files
              .where((f) => f.path != null && f.path!.isNotEmpty)
              .map((f) => Uri.file(f.path!).toString())
              .toList();
        } catch (_) {
          return <String>[];
        }
      });
    }

    _controller = controller;
  }

  Future<void> _reload() async {
    setState(() {
      _hasError = false;
      _errorMessage = '';
      _progress = 0.1;
    });
    await _controller?.reload();
  }

  @override
  Widget build(BuildContext context) {
    // En el visor web en tiempo real (http://127.0.0.1:5170 / 5173) mostramos Trimix Live interactivo
    if (kIsWeb && !widget.disableWebView) {
      return Scaffold(
        backgroundColor: const Color(0xFFFCF8FA),
        body: SafeArea(
          child: Column(
            children: [
              Container(
                height: 36,
                padding: const EdgeInsets.symmetric(horizontal: 10),
                decoration: const BoxDecoration(
                  color: Color(0xFFFFFFFF),
                  border: Border(
                    bottom: BorderSide(color: Color(0xFFF3E8EE), width: 1),
                  ),
                ),
                child: Row(
                  children: [
                    Image.asset('assets/logo_trimix.png', width: 18, height: 18),
                    const SizedBox(width: 6),
                    const Expanded(
                      child: Text(
                        'Trimix Live · v2.3',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF18181B),
                        ),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    IconButton(
                      tooltip: 'Recargar',
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
                      icon: const Icon(Icons.refresh, size: 16, color: Color(0xFFEC4899)),
                      onPressed: () => setState(() => _webReloadKey++),
                    ),
                    IconButton(
                      tooltip: 'Abrir en navegador',
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
                      icon: const Icon(Icons.open_in_new, size: 15, color: Color(0xFF52525B)),
                      onPressed: () => launchUrl(
                        Uri.parse(kTrimixLiveUrl),
                        mode: LaunchMode.externalApplication,
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: buildWebLiveFrame(kTrimixLiveUrl, reloadKey: _webReloadKey),
              ),
            ],
          ),
        ),
      );
    }

    if (!_isMobileNative || _controller == null) {
      return Scaffold(
        backgroundColor: const Color(0xFFFCF8FA),
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Image.asset('assets/logo_trimix.png', width: 88, height: 88),
                  const SizedBox(height: 16),
                  const Text(
                    'Trimix',
                    style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Estudio Creativo IA para Redes Sociales · v2.3 Live',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Colors.black54, fontSize: 14),
                  ),
                  const SizedBox(height: 20),
                  FilledButton.icon(
                    onPressed: () => launchUrl(
                      Uri.parse(kTrimixLiveUrl),
                      mode: LaunchMode.externalApplication,
                    ),
                    icon: const Icon(Icons.open_in_new),
                    label: const Text('Abrir Trimix Live'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, Object? result) async {
        if (didPop) return;
        final canGoBack = await _controller!.canGoBack();
        if (canGoBack) {
          await _controller!.goBack();
        }
      },
      child: Scaffold(
        backgroundColor: const Color(0xFFFCF8FA),
        body: SafeArea(
          child: Stack(
            children: [
              WebViewWidget(controller: _controller!),
              if (_progress > 0 && _progress < 1.0)
                Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  child: LinearProgressIndicator(
                    value: _progress,
                    minHeight: 3,
                    backgroundColor: const Color(0xFFFFE4F0),
                    valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFFEC4899)),
                  ),
                ),
              if (!_initialLoadDone && !_hasError)
                Container(
                  color: const Color(0xFFFCF8FA),
                  alignment: Alignment.center,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Image.asset('assets/logo_trimix.png', width: 84, height: 84),
                      const SizedBox(height: 16),
                      const Text(
                        'Trimix',
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w900,
                          color: Color(0xFF18181B),
                        ),
                      ),
                      const SizedBox(height: 12),
                      const SizedBox(
                        width: 28,
                        height: 28,
                        child: CircularProgressIndicator(
                          strokeWidth: 3,
                          color: Color(0xFFEC4899),
                        ),
                      ),
                    ],
                  ),
                ),
              if (_hasError)
                Container(
                  color: const Color(0xFFFCF8FA),
                  alignment: Alignment.center,
                  padding: const EdgeInsets.all(28),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Image.asset('assets/logo_trimix.png', width: 72, height: 72),
                      const SizedBox(height: 16),
                      const Text(
                        'Sin conexión con Trimix',
                        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        _errorMessage.isNotEmpty
                            ? _errorMessage
                            : 'Revisa tu conexión a internet e intenta nuevamente.',
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: Colors.black54, fontSize: 13),
                      ),
                      const SizedBox(height: 18),
                      FilledButton.icon(
                        onPressed: _reload,
                        style: FilledButton.styleFrom(
                          backgroundColor: const Color(0xFFEC4899),
                        ),
                        icon: const Icon(Icons.refresh),
                        label: const Text('Reintentar'),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
