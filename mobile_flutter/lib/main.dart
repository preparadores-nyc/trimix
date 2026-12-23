import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart' show defaultTargetPlatform, kIsWeb;
import 'package:flutter/material.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';
import 'package:url_launcher/url_launcher.dart';

const String kDefaultTrimixApi = 'https://trimix-production.up.railway.app';

void main() {
  runApp(const TrimixApp());
}

class TrimixApp extends StatelessWidget {
  final Locale? previewLocale;
  final TransitionBuilder? previewBuilder;

  const TrimixApp({super.key, this.previewLocale, this.previewBuilder});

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
        scaffoldBackgroundColor: const Color(0xFFFFF9FC),
      ),
      home: const TrimixHomeScreen(),
    );
  }
}

class TrimixHomeScreen extends StatefulWidget {
  const TrimixHomeScreen({super.key});

  @override
  State<TrimixHomeScreen> createState() => _TrimixHomeScreenState();
}

class _TrimixHomeScreenState extends State<TrimixHomeScreen> with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  int _tabIndex = 0;
  final String _apiBase = kDefaultTrimixApi;
  String _token = '';
  Map<String, dynamic> _authConfig = {};
  Map<String, dynamic>? _user;
  Map<String, dynamic>? _plan;
  List<dynamic> _plans = [];
  List<dynamic> _brands = [];
  List<dynamic> _templates = [];
  List<dynamic> _templateCategories = [];
  List<dynamic> _contentAngleOptions = [];
  String _tplCategory = 'all';
  String _tplFormat = 'story';
  String _tplQuery = '';
  String _activeBrandId = '';
  Map<String, dynamic>? _activeJob;
  Timer? _pollTimer;
  String _statusMsg = 'Analiza tu marca y genera 3 Historias + 1 Video Reel al instante.';
  bool _busy = false;

  late final AnimationController _floatCtrl;

  bool _chkIg = true;
  bool _chkFb = true;
  bool _schedEnabled = false;

  final TextEditingController _anSourceCtrl = TextEditingController();
  final TextEditingController _anNameCtrl = TextEditingController();
  final TextEditingController _anNicheCtrl = TextEditingController();
  final TextEditingController _schedTimeCtrl = TextEditingController(text: '11:00');
  final TextEditingController _tplSearchCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _floatCtrl = AnimationController(vsync: this, duration: const Duration(seconds: 3))..repeat(reverse: true);
    _bootstrap();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refreshSession();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _floatCtrl.dispose();
    _pollTimer?.cancel();
    _anSourceCtrl.dispose();
    _anNameCtrl.dispose();
    _anNicheCtrl.dispose();
    _schedTimeCtrl.dispose();
    _tplSearchCtrl.dispose();
    super.dispose();
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        if (_token.isNotEmpty) 'Authorization': 'Bearer $_token',
      };

  Future<void> _bootstrap() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('trimix_token') ?? '';
    await Future.wait([_loadConfigAndPlans(), _refreshSession()]);
  }

  Future<void> _loadConfigAndPlans() async {
    try {
      final cfgR = await http.get(Uri.parse('$_apiBase/api/auth/config')).timeout(const Duration(seconds: 8));
      final plR = await http.get(Uri.parse('$_apiBase/api/plans')).timeout(const Duration(seconds: 8));
      final tplR = await http.get(Uri.parse('$_apiBase/api/templates'), headers: _headers()).timeout(const Duration(seconds: 8));
      final angR = await http.get(Uri.parse('$_apiBase/api/content-angles')).timeout(const Duration(seconds: 8));
      final cfgJ = jsonDecode(cfgR.body) as Map<String, dynamic>;
      final plJ = jsonDecode(plR.body) as Map<String, dynamic>;
      final tplJ = jsonDecode(tplR.body) as Map<String, dynamic>;
      final angJ = jsonDecode(angR.body) as Map<String, dynamic>;
      if (!mounted) return;
      setState(() {
        _authConfig = cfgJ;
        if (plJ['ok'] == true) _plans = (plJ['plans'] as List<dynamic>?) ?? [];
        if (tplJ['ok'] == true) {
          _templates = (tplJ['templates'] as List<dynamic>?) ?? [];
          _templateCategories = (tplJ['categories'] as List<dynamic>?) ?? [];
        }
        if (angJ['ok'] == true) {
          _contentAngleOptions = (angJ['options'] as List<dynamic>?) ?? [];
        }
      });
    } catch (_) {}
  }

  Color _parseHexColor(dynamic val, Color fallback) {
    final s = (val ?? '').toString().trim();
    if (!s.startsWith('#')) return fallback;
    final hex = s.substring(1);
    if (hex.length == 6) {
      final parsed = int.tryParse('FF$hex', radix: 16);
      if (parsed != null) return Color(parsed);
    }
    return fallback;
  }

  Map<String, dynamic>? _activeBrand() {
    return _brands.cast<Map<String, dynamic>?>().firstWhere(
          (b) => b?['id'] == _activeBrandId,
          orElse: () => _brands.isNotEmpty ? _brands.first as Map<String, dynamic> : null,
        );
  }

  Future<void> _saveBrandTemplates(Map<String, dynamic> patch) async {
    if (_activeBrandId.isEmpty) await _refreshSession();
    if (_activeBrandId.isEmpty) return;
    try {
      await http.post(
        Uri.parse('$_apiBase/api/brands'),
        headers: _headers(),
        body: jsonEncode({'id': _activeBrandId, ...patch}),
      );
      await _refreshSession();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Modelo de flyer actualizado para tu marca.'), duration: Duration(seconds: 2)),
        );
      }
    } catch (_) {}
  }

  Future<void> _refreshSession() async {
    try {
      final meResp = await http.get(Uri.parse('$_apiBase/api/auth/me'), headers: _headers()).timeout(const Duration(seconds: 8));
      final me = jsonDecode(meResp.body) as Map<String, dynamic>;
      final brResp = await http.get(Uri.parse('$_apiBase/api/brands'), headers: _headers()).timeout(const Duration(seconds: 8));
      final br = jsonDecode(brResp.body) as Map<String, dynamic>;
      if (!mounted) return;
      setState(() {
        _user = me['user'] as Map<String, dynamic>?;
        _plan = me['plan'] as Map<String, dynamic>?;
        _brands = (br['brands'] as List<dynamic>?) ?? [];
        if (_brands.isNotEmpty && !_brands.any((b) => b['id'] == _activeBrandId)) {
          _activeBrandId = _brands.first['id'] as String;
        }
      });
    } catch (_) {}
  }

  Future<String?> _signInWithGoogle() async {
    try {
      final webClientId = (_authConfig['googleClientId'] ?? '3357726680-6he2hok3m45vlfm7g8jqju2haei721ss.apps.googleusercontent.com').toString().trim();
      final gs = GoogleSignIn(
        scopes: const ['email', 'profile'],
        clientId: kIsWeb && webClientId.isNotEmpty ? webClientId : null,
        serverClientId: !kIsWeb && webClientId.isNotEmpty ? webClientId : null,
      );
      final acc = await gs.signIn();
      if (acc == null) return 'Inicio con Google cancelado.';
      final auth = await acc.authentication;
      final resp = await http.post(
        Uri.parse('$_apiBase/api/auth/google'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'idToken': auth.idToken, 'accessToken': auth.accessToken}),
      );
      final j = jsonDecode(resp.body) as Map<String, dynamic>;
      if (j['ok'] == true) {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('trimix_token', j['token'] as String);
        _token = j['token'] as String;
        await _refreshSession();
        return null;
      }
      return (j['error'] ?? 'No se pudo iniciar con Google').toString();
    } catch (e) {
      return 'Error Google: $e';
    }
  }

  Future<String?> _signInWithApple() async {
    try {
      final isAppleNative = !kIsWeb &&
          (defaultTargetPlatform == TargetPlatform.iOS ||
              defaultTargetPlatform == TargetPlatform.macOS);
      final appleClientId = (_authConfig['appleClientId'] ?? '').toString().trim();
      if (!isAppleNative && (_authConfig['appleWebEnabled'] != true || appleClientId.isEmpty)) {
        return 'Apple Sign-In web requiere activar Services ID (membresía Apple Developer Program de TSUNAMI SpA). En este visor puedes probar con Google o tu correo.';
      }
      final clientId = appleClientId.isNotEmpty ? appleClientId : 'cl.trimix.web';
      final redirectUri = (_authConfig['appleRedirectUri'] ?? '$_apiBase/api/auth/apple/callback').toString();
      final cred = await SignInWithApple.getAppleIDCredential(
        scopes: [AppleIDAuthorizationScopes.email, AppleIDAuthorizationScopes.fullName],
        webAuthenticationOptions: !isAppleNative
            ? WebAuthenticationOptions(
                clientId: clientId,
                redirectUri: Uri.parse(redirectUri),
              )
            : null,
      );
      final resp = await http.post(
        Uri.parse('$_apiBase/api/auth/apple'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'identityToken': cred.identityToken,
          'givenName': cred.givenName,
          'familyName': cred.familyName,
          'email': cred.email,
        }),
      );
      final j = jsonDecode(resp.body) as Map<String, dynamic>;
      if (j['ok'] == true) {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('trimix_token', j['token'] as String);
        _token = j['token'] as String;
        await _refreshSession();
        return null;
      }
      return (j['error'] ?? 'No se pudo iniciar con Apple').toString();
    } catch (e) {
      return 'Error Apple: $e';
    }
  }

  Future<void> _openAccountDialog() async {
    final nameCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    String errMsg = '';
    final isLogged = _token.isNotEmpty && _user != null && _user!['email'] != null;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Tu Cuenta Trimix', style: TextStyle(fontWeight: FontWeight.w900)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (isLogged) ...[
                  Chip(label: Text('${_user!['email']} · ${(_plan?['name'] ?? 'Demo').toString()}')),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: () async {
                      await http.post(Uri.parse('$_apiBase/api/plans/sync-subscription'), headers: _headers());
                      await _refreshSession();
                      if (ctx.mounted) Navigator.pop(ctx);
                    },
                    child: const Text('Sincronizar suscripción Mercado Pago'),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    onPressed: () async {
                      await http.delete(Uri.parse('$_apiBase/api/auth/account'), headers: _headers());
                      final prefs = await SharedPreferences.getInstance();
                      await prefs.remove('trimix_token');
                      _token = '';
                      await _refreshSession();
                      if (ctx.mounted) Navigator.pop(ctx);
                    },
                    child: const Text('Eliminar mi cuenta', style: TextStyle(color: Colors.red)),
                  ),
                  TextButton(
                    onPressed: () async {
                      final prefs = await SharedPreferences.getInstance();
                      await prefs.remove('trimix_token');
                      _token = '';
                      await _refreshSession();
                      if (ctx.mounted) Navigator.pop(ctx);
                    },
                    child: const Text('Cerrar sesión'),
                  ),
                ] else ...[
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton(
                      onPressed: () async {
                        final err = await _signInWithGoogle();
                        if (err == null && ctx.mounted) {
                          Navigator.pop(ctx);
                        } else {
                          setS(() => errMsg = err ?? '');
                        }
                      },
                      child: const Text('Continuar con Google'),
                    ),
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: const Color(0xFF111827)),
                      onPressed: () async {
                        final err = await _signInWithApple();
                        if (err == null && ctx.mounted) {
                          Navigator.pop(ctx);
                        } else {
                          setS(() => errMsg = err ?? '');
                        }
                      },
                      child: const Text('Continuar con Apple'),
                    ),
                  ),
                  const Divider(height: 22),
                  TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Nombre (al registrarte)')),
                  TextField(controller: emailCtrl, decoration: const InputDecoration(labelText: 'Correo electrónico')),
                  TextField(controller: passCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña')),
                ],
                if (errMsg.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(errMsg, style: const TextStyle(color: Colors.red, fontSize: 12)),
                  ),
              ],
            ),
          ),
          actions: isLogged
              ? [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cerrar'))]
              : [
                  TextButton(
                    onPressed: () async {
                      final resp = await http.post(
                        Uri.parse('$_apiBase/api/auth/login'),
                        headers: {'Content-Type': 'application/json'},
                        body: jsonEncode({'email': emailCtrl.text.trim(), 'password': passCtrl.text}),
                      );
                      final j = jsonDecode(resp.body) as Map<String, dynamic>;
                      if (j['ok'] == true) {
                        final prefs = await SharedPreferences.getInstance();
                        await prefs.setString('trimix_token', j['token'] as String);
                        _token = j['token'] as String;
                        if (ctx.mounted) Navigator.pop(ctx);
                        await _refreshSession();
                      } else {
                        setS(() => errMsg = (j['error'] ?? 'Error').toString());
                      }
                    },
                    child: const Text('Entrar'),
                  ),
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                    onPressed: () async {
                      final resp = await http.post(
                        Uri.parse('$_apiBase/api/auth/register'),
                        headers: {'Content-Type': 'application/json'},
                        body: jsonEncode({'name': nameCtrl.text.trim(), 'email': emailCtrl.text.trim(), 'password': passCtrl.text}),
                      );
                      final j = jsonDecode(resp.body) as Map<String, dynamic>;
                      if (j['ok'] == true) {
                        final prefs = await SharedPreferences.getInstance();
                        await prefs.setString('trimix_token', j['token'] as String);
                        _token = j['token'] as String;
                        if (ctx.mounted) Navigator.pop(ctx);
                        await _refreshSession();
                      } else {
                        setS(() => errMsg = (j['error'] ?? 'Error').toString());
                      }
                    },
                    child: const Text('Crear Cuenta'),
                  ),
                ],
        ),
      ),
    );
  }

  Future<void> _checkoutPlanWithMercadoPago(String planId, String billingType) async {
    if (_token.isEmpty) {
      await _openAccountDialog();
      if (_token.isEmpty) return;
    }
    final resp = await http.post(
      Uri.parse('$_apiBase/api/plans/checkout'),
      headers: _headers(),
      body: jsonEncode({'planId': planId, 'billingType': billingType}),
    );
    final j = jsonDecode(resp.body) as Map<String, dynamic>;
    if (!mounted) return;
    if (j['ok'] == true) {
      final url = (j['checkoutUrl'] ?? j['initPoint'] ?? '').toString();
      if (url.isNotEmpty) {
        await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      } else {
        await _refreshSession();
      }
    } else {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text((j['error'] ?? 'Error').toString())));
    }
  }

  Future<void> _analyzeBrand() async {
    setState(() {
      _busy = true;
      _statusMsg = 'Leyendo en profundidad perfil, publicaciones y contenido...';
    });
    try {
      final resp = await http.post(
        Uri.parse('$_apiBase/api/analyzer'),
        headers: _headers(),
        body: jsonEncode({
          'brandId': _activeBrandId,
          'platform': _chkIg ? 'instagram' : 'facebook',
          'sourceUrl': _anSourceCtrl.text.trim(),
          'handle': _anSourceCtrl.text.trim(),
          'businessName': _anNameCtrl.text.trim(),
          'niche': _anNicheCtrl.text.trim(),
        }),
      );
      final j = jsonDecode(resp.body) as Map<String, dynamic>;
      await _refreshSession();
      final recCat = (j['analyzed']?['templateCategory'] ?? 'all').toString();
      final postsRead = j['analyzed']?['deepProfile']?['postsAnalyzed'] ?? 0;
      setState(() {
        if (j['ok'] == true) {
          _tplCategory = recCat;
          _statusMsg = '🧠 Análisis profundo listo ($postsRead posts leídos). Categoría sugerida: $recCat.';
        } else {
          _statusMsg = (j['error'] ?? 'Error').toString();
        }
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _connectPlatformSmart(String platform) async {
    if (_activeBrandId.isEmpty) await _refreshSession();
    final oauth = (_authConfig['oauth'] as Map<String, dynamic>?) ?? {};
    final enabled = platform == 'facebook'
        ? oauth['facebookEnabled'] == true
        : (platform == 'instagram' && oauth['instagramEnabled'] == true);
    if (!enabled) {
      if (mounted) {
        setState(() {
          _statusMsg = 'OAuth oficial de ${platform.toUpperCase()} no está habilitado en el servidor.';
        });
      }
      return;
    }
    final tokenParam = _token.isNotEmpty ? '&token=${Uri.encodeQueryComponent(_token)}' : '';
    final url = '$_apiBase/api/oauth/$platform/start?brandId=${Uri.encodeQueryComponent(_activeBrandId)}&channel=mobile$tokenParam';
    setState(() {
      if (platform == 'instagram') _chkIg = true;
      if (platform == 'facebook') _chkFb = true;
      _statusMsg = 'Abriendo autorización oficial OAuth de ${platform.toUpperCase()}...';
    });
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  Widget _buildOAuthBadgesAndSwitcher() {
    final brand = _brands.cast<Map<String, dynamic>?>().firstWhere(
          (b) => b?['id'] == _activeBrandId,
          orElse: () => null,
        );
    final creds = (brand?['credentials'] as Map<String, dynamic>?) ?? {};
    final fb = (creds['facebook'] as Map<String, dynamic>?) ?? {};
    final ig = (creds['instagram'] as Map<String, dynamic>?) ?? {};
    final pages = (fb['oauthPages'] as List<dynamic>?) ?? [];
    final fbUserConnected = fb['oauthUserConnected'] == true;
    final hasAnyOAuth = fbUserConnected || fb['oauthConnected'] == true || ig['oauthConnected'] == true;

    String badgeLabel(Map<String, dynamic> c, String def) {
      if (c['oauthConnected'] == true) {
        return 'OAuth · ${(c['oauthPageName'] ?? c['oauthUsername'] ?? 'Conectada').toString()}';
      }
      if (c['oauthUserConnected'] == true) {
        return 'Sin Páginas (${(c['oauthUserName'] ?? 'Personal').toString()})';
      }
      return def;
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            Chip(label: Text('FB: ${badgeLabel(fb, "Sin conectar")}', style: const TextStyle(fontSize: 11))),
            Chip(label: Text('IG: ${badgeLabel(ig, "Sin conectar")}', style: const TextStyle(fontSize: 11))),
          ],
        ),
        if (hasAnyOAuth) ...[
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFF8FAFC),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0x3318181B)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        pages.isNotEmpty
                            ? 'Páginas detectadas en Facebook (${pages.length})'
                            : 'Cuenta Facebook conectada (${fb['oauthUserName'] ?? 'Usuario'})',
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                      ),
                    ),
                    TextButton(
                      onPressed: () async {
                        if (_activeBrandId.isEmpty) return;
                        await http.post(
                          Uri.parse('$_apiBase/api/brands/$_activeBrandId/oauth/disconnect'),
                          headers: _headers(),
                          body: jsonEncode({'platform': 'all'}),
                        );
                        await _refreshSession();
                      },
                      child: const Text('Desvincular', style: TextStyle(fontSize: 12, color: Colors.red)),
                    ),
                  ],
                ),
                if (pages.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEF2F2),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: const Color(0xFFFCA5A5)),
                    ),
                    child: const Text(
                      '❌ No encontramos ninguna Página administrada en tu Facebook. Una cuenta personal sin Página NO sirve en Trimix. Crea una Página de negocio en Facebook y vuelve a presionar Conectar Facebook.',
                      style: TextStyle(fontSize: 11.5, color: Color(0xFF991B1B), fontWeight: FontWeight.w600),
                    ),
                  )
                else ...[
                  const Text('Elige cuál Página conectar:', style: TextStyle(fontSize: 11.5, color: Colors.black54)),
                  const SizedBox(height: 6),
                  for (final p in pages) ...[
                    Builder(
                      builder: (_) {
                        final selected = p['id']?.toString() == fb['oauthPageId']?.toString();
                        final code = (p['statusCode'] ?? '').toString();
                        final String badgeText = code == 'ready_both'
                            ? '✅ Sirve (FB + IG)'
                            : (code == 'fb_only' ? '⚠️ Sirve solo FB' : '❌ No sirve');
                        final Color badgeBg = code == 'ready_both'
                            ? const Color(0xFFDCFCE7)
                            : (code == 'fb_only' ? const Color(0xFFFEF3C7) : const Color(0xFFFEE2E2));
                        final Color badgeFg = code == 'ready_both'
                            ? const Color(0xFF166534)
                            : (code == 'fb_only' ? const Color(0xFF92400E) : const Color(0xFF991B1B));
                        return InkWell(
                          onTap: () async {
                            final pageId = p['id']?.toString();
                            if (pageId == null || pageId.isEmpty || _activeBrandId.isEmpty) return;
                            await http.post(
                              Uri.parse('$_apiBase/api/brands/$_activeBrandId/oauth/select-page'),
                              headers: _headers(),
                              body: jsonEncode({'pageId': pageId}),
                            );
                            await _refreshSession();
                          },
                          borderRadius: BorderRadius.circular(10),
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 6),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: selected ? const Color(0xFFFFF1F8) : Colors.white,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: selected ? const Color(0xFFEC4899) : const Color(0x2218181B),
                                width: selected ? 1.5 : 1,
                              ),
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  selected ? Icons.radio_button_checked : Icons.radio_button_unchecked,
                                  size: 18,
                                  color: selected ? const Color(0xFFEC4899) : Colors.black45,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text((p['name'] ?? '').toString(), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
                                      Text(
                                        (p['statusReason'] ?? '').toString(),
                                        style: const TextStyle(fontSize: 11, color: Colors.black54),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 6),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                  decoration: BoxDecoration(color: badgeBg, borderRadius: BorderRadius.circular(999)),
                                  child: Text(badgeText, style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800, color: badgeFg)),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ],
                ],
              ],
            ),
          ),
        ],
      ],
    );
  }

  Future<void> _launchBatch(String mode) async {
    final targets = <String>[
      if (_chkIg) 'instagram',
      if (_chkFb) 'facebook',
    ];
    setState(() {
      _busy = true;
      _statusMsg = mode == 'preview' ? 'Creando tus 3 Historias + Flyer...' : 'Publicando en tus redes conectadas...';
    });
    try {
      final resp = await http.post(
        Uri.parse('$_apiBase/api/jobs/run'),
        headers: _headers(),
        body: jsonEncode({'brandId': _activeBrandId, 'mode': mode, 'targets': targets}),
      );
      final j = jsonDecode(resp.body) as Map<String, dynamic>;
      if (j['ok'] == true) {
        _activeJob = j['job'] as Map<String, dynamic>;
        _pollJob(_activeJob!['id'] as String);
      } else {
        setState(() {
          _busy = false;
          _statusMsg = (j['error'] ?? 'Activa tu suscripción para continuar').toString();
          if (j['recommendedPlan'] != null) _tabIndex = 2;
        });
      }
    } catch (e) {
      setState(() {
        _busy = false;
        _statusMsg = 'Error de conexión: $e';
      });
    }
  }

  void _pollJob(String jobId) {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 2), (t) async {
      try {
        final resp = await http.get(Uri.parse('$_apiBase/api/jobs/$jobId'), headers: _headers());
        final j = jsonDecode(resp.body) as Map<String, dynamic>;
        if (j['ok'] != true) return;
        final job = j['job'] as Map<String, dynamic>;
        final st = (job['status'] ?? '').toString();
        final logs = (job['logs'] as List<dynamic>?) ?? [];
        final lastLog = logs.isNotEmpty ? logs.last.toString() : '';
        setState(() {
          _activeJob = job;
          if (st == 'completed') {
            _statusMsg = lastLog.isNotEmpty ? '✅ $lastLog' : '✅ ¡Listo!';
          } else if (st == 'failed' || st == 'blocked_captcha') {
            _statusMsg = '⚠️ ${(job['error'] ?? (lastLog.isNotEmpty ? lastLog : 'No se pudo completar')).toString()}';
          } else {
            _statusMsg = lastLog.isNotEmpty ? lastLog : 'Procesando...';
          }
        });
        if (st == 'waiting_2fa') {
          t.cancel();
          _prompt2FA(jobId);
        } else if (st != 'running') {
          t.cancel();
          setState(() => _busy = false);
        }
      } catch (_) {}
    });
  }

  Future<void> _prompt2FA(String jobId) async {
    final ctrl = TextEditingController();
    final code = await showDialog<String>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        title: const Text('Código de Seguridad 2FA'),
        content: TextField(controller: ctrl, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: 'Código de 6 dígitos')),
        actions: [
          FilledButton(onPressed: () => Navigator.pop(ctx, ctrl.text.trim()), child: const Text('Confirmar')),
        ],
      ),
    );
    if (code != null && code.isNotEmpty) {
      await http.post(Uri.parse('$_apiBase/api/jobs/$jobId/2fa'), headers: _headers(), body: jsonEncode({'code': code}));
      _pollJob(jobId);
    }
  }

  Widget _buildHero3dBanner() {
    return AnimatedBuilder(
      animation: _floatCtrl,
      builder: (context, child) {
        final dy = (_floatCtrl.value - 0.5) * 10;
        final rotY = (_floatCtrl.value - 0.5) * 0.14;
        return Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(28),
            gradient: const LinearGradient(
              colors: [Color(0xFFFFE4F2), Color(0xFFF3E8FF), Color(0xFFE0F2FE)],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            border: Border.all(color: const Color(0xFF18181B), width: 1.4),
            boxShadow: const [BoxShadow(color: Color(0x33EC4899), blurRadius: 28, offset: Offset(0, 14))],
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(color: const Color(0xFFEC4899), borderRadius: BorderRadius.circular(999)),
                      child: Text(
                        'PLAN: ${(_plan?['name'] ?? 'DEMO GRATIS').toString().toUpperCase()}',
                        style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w900),
                      ),
                    ),
                    const SizedBox(height: 10),
                    const Text('3 Historias + 1 Reel en piloto automático', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, height: 1.1)),
                    const SizedBox(height: 6),
                    Text(_statusMsg, style: const TextStyle(fontSize: 12.5, color: Colors.black87, fontWeight: FontWeight.w600)),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Transform(
                alignment: Alignment.center,
                transform: Matrix4.identity()
                  ..setEntry(3, 2, 0.002)
                  ..translateByDouble(0.0, dy, 0.0, 1.0)
                  ..rotateY(rotY),
                child: Image.asset('assets/logo_trimix.png', width: 88, height: 88),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildCompatibilityAndRequirementsCard() {
    final brand = _brands.cast<Map<String, dynamic>?>().firstWhere(
          (b) => b?['id'] == _activeBrandId,
          orElse: () => null,
        );
    final creds = (brand?['credentials'] as Map<String, dynamic>?) ?? {};
    final compat = (creds['compatibility'] as Map<String, dynamic>?) ?? {};
    final overall = (compat['overallStatus'] ?? 'pending').toString();
    final headline = (compat['headline'] ?? 'ℹ️ Conecta tu cuenta Meta para validar compatibilidad').toString();
    final detail = (compat['detail'] ?? 'Autoriza tu Página de Facebook e Instagram Profesional para verificar compatibilidad.').toString();
    final checks = (compat['checks'] as List<dynamic>?) ?? [];

    final Color bg = overall == 'ready'
        ? const Color(0xFFF0FDF4)
        : (overall == 'partial' ? const Color(0xFFFFFBEB) : const Color(0xFFFDF2F8));
    final Color border = overall == 'ready'
        ? const Color(0xFF22C55E)
        : (overall == 'partial' ? const Color(0xFFF59E0B) : const Color(0xFFEC4899));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          margin: const EdgeInsets.only(top: 10),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14), border: Border.all(color: border)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(headline, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w900)),
              const SizedBox(height: 4),
              Text(detail, style: const TextStyle(fontSize: 12, color: Colors.black87)),
              for (final ck in checks) ...[
                const SizedBox(height: 4),
                Text(
                  '${ck['ok'] == true ? '✅' : (ck['level'] == 'warn' ? '⚠️' : '⏳')} ${ck['label']}: ${ck['note']}',
                  style: const TextStyle(fontSize: 11.5),
                ),
              ],
            ],
          ),
        ),
        Container(
          margin: const EdgeInsets.only(top: 10),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0xFFF8FAFC),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0x2218181B)),
          ),
          child: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('📋 Requisitos de tu cuenta Meta', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900)),
              SizedBox(height: 6),
              Text('• Facebook: Página de negocio/marca (no perfil personal).', style: TextStyle(fontSize: 11.5)),
              SizedBox(height: 3),
              Text('• Instagram: cuenta Profesional (Empresa o Creador) vinculada a tu Página.', style: TextStyle(fontSize: 11.5)),
              SizedBox(height: 3),
              Text('• Publicación: 3 Historias (9:16) + 1 Video Reel MP4 para el Feed.', style: TextStyle(fontSize: 11.5)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildDeepProfileCard() {
    final brand = _activeBrand();
    final dp = brand?['deepProfile'] as Map<String, dynamic>?;
    if (dp == null) return const SizedBox.shrink();
    final recCat = (dp['recommendedCategory'] ?? 'energeticos').toString();
    final tone = (dp['tone'] ?? 'Moderno').toString();
    final summary = (dp['summary'] ?? '').toString();
    final postsCount = dp['postsAnalyzed'] ?? 0;
    final products = (dp['products'] as List<dynamic>?) ?? [];
    final discoveredWeb = (dp['discoveredWebsite'] ?? '').toString();
    final keywords = ((dp['keywords'] as List<dynamic>?) ?? []).take(6).map((e) => e.toString()).toList();
    final offers = ((dp['offers'] as List<dynamic>?) ?? []).take(3).map((e) => e.toString()).toList();

    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF1F8),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFEC4899)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text('🧠 Análisis Profundo del Perfil', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w900)),
              ),
              Chip(label: Text('$postsCount posts · ${products.length} prod.', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800))),
            ],
          ),
          if (discoveredWeb.isNotEmpty) ...[
            const SizedBox(height: 3),
            Text('🌐 Web investigada: ${discoveredWeb.replaceFirst(RegExp(r'^https?://'), '')}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
          ],
          if (summary.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(summary, style: const TextStyle(fontSize: 11.5, color: Colors.black87)),
          ],
          const SizedBox(height: 6),
          Text('Tono detectado: $tone', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
          Text('Categoría recomendada: ${recCat.toUpperCase()}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: Color(0xFFBE185D))),
          if (products.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text('🛍️ Productos detectados (1 nuevo cada día):', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Wrap(
              spacing: 5,
              runSpacing: 4,
              children: [
                for (final p in products.take(8))
                  Chip(
                    label: Text(
                      '📦 ${p['name']}${(p['price'] ?? '').toString().isNotEmpty ? ' · ${p['price']}' : ''}',
                      style: const TextStyle(fontSize: 10),
                    ),
                    visualDensity: VisualDensity.compact,
                  ),
              ],
            ),
          ],
          if (offers.isNotEmpty || keywords.isNotEmpty) ...[
            const SizedBox(height: 6),
            Wrap(
              spacing: 5,
              runSpacing: 4,
              children: [
                for (final o in offers)
                  Chip(label: Text('🏷️ $o', style: const TextStyle(fontSize: 10)), visualDensity: VisualDensity.compact),
                for (final k in keywords)
                  Chip(label: Text('#$k', style: const TextStyle(fontSize: 10)), visualDensity: VisualDensity.compact),
              ],
            ),
          ],
          const SizedBox(height: 6),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF18181B), visualDensity: VisualDensity.compact),
            onPressed: () {
              setState(() {
                _tplCategory = recCat;
                _tabIndex = 1;
              });
            },
            child: Text('Explorar modelos de ${recCat.toUpperCase()} →', style: const TextStyle(fontSize: 12)),
          ),
        ],
      ),
    );
  }

  Widget _buildContentAnglesSection() {
    final brand = _activeBrand();
    final rawAngles = (brand?['contentAngles'] as List<dynamic>?) ?? ['detallar_pedido', 'como_solicitar', 'beneficios_diferenciales'];
    final selected = rawAngles.map((e) => e.toString()).toSet();
    final prods = (brand?['products'] as List<dynamic>?) ?? [];
    final opts = _contentAngleOptions.isNotEmpty
        ? _contentAngleOptions
        : [
            {'id': 'detallar_pedido', 'icon': '📦', 'label': 'Detallar cada producto'},
            {'id': 'como_solicitar', 'icon': '📲', 'label': 'Cómo solicitar'},
            {'id': 'beneficios_diferenciales', 'icon': '🚀', 'label': 'Beneficios clave'},
            {'id': 'precios_ofertas', 'icon': '🏷️', 'label': 'Precios y ofertas'},
            {'id': 'preguntas_frecuentes', 'icon': '❓', 'label': 'Dudas frecuentes'},
            {'id': 'casos_exito', 'icon': '⭐', 'label': 'Prueba social'},
          ];

    return Container(
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0x2218181B)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('💬 ¿De qué quieres que hable el contenido?', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900)),
          const SizedBox(height: 4),
          const Text('Selección múltiple: cada día rotamos un producto distinto aplicando estos enfoques.', style: TextStyle(fontSize: 11.5, color: Colors.black54)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final opt in opts)
                FilterChip(
                  label: Text('${opt['icon'] ?? '✨'} ${opt['label']}', style: const TextStyle(fontSize: 11.5)),
                  selected: selected.contains(opt['id'].toString()),
                  selectedColor: const Color(0xFFFCE7F3),
                  onSelected: (isOn) {
                    final next = Set<String>.from(selected);
                    if (isOn) {
                      next.add(opt['id'].toString());
                    } else if (next.length > 1) {
                      next.remove(opt['id'].toString());
                    }
                    _saveBrandTemplates({'contentAngles': next.toList()});
                  },
                ),
            ],
          ),
          if (prods.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text('📦 Productos detectados (${prods.length} · 1 nuevo cada día):', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Wrap(
              spacing: 5,
              runSpacing: 4,
              children: [
                for (final p in prods.take(8))
                  Chip(
                    label: Text((p['name'] ?? '').toString(), style: const TextStyle(fontSize: 10.5)),
                    visualDensity: VisualDensity.compact,
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildMiniTemplateVisual(Map<String, dynamic> tpl, bool isStory) {
    final c = (tpl['colors'] as Map<String, dynamic>?) ?? {};
    final bg = _parseHexColor(c['bg'], const Color(0xFF111827));
    final bg2 = _parseHexColor(c['bg2'], bg);
    final accent = _parseHexColor(c['accent'], const Color(0xFFEC4899));
    final accent2 = _parseHexColor(c['accent2'], accent);
    final ink = _parseHexColor(c['ink'], Colors.white);
    final dark = tpl['dark'] == true;
    final surface = dark ? Colors.white.withValues(alpha: 0.1) : Colors.white.withValues(alpha: 0.92);
    final arch = (tpl['archetype'] ?? 'bento_saas').toString();

    return AspectRatio(
      aspectRatio: isStory ? 9 / 14 : 4 / 4.6,
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          gradient: LinearGradient(colors: [bg, bg2], begin: Alignment.topLeft, end: Alignment.bottomRight),
          border: Border.all(color: arch == 'brutalist_pop' ? Colors.black : accent.withValues(alpha: 0.5), width: arch == 'brutalist_pop' ? 2.2 : 1.2),
        ),
        padding: const EdgeInsets.all(10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  width: 34,
                  height: 7,
                  decoration: BoxDecoration(color: accent, borderRadius: BorderRadius.circular(99)),
                ),
                Container(
                  width: 14,
                  height: 14,
                  decoration: BoxDecoration(color: accent2.withValues(alpha: 0.8), shape: BoxShape.circle),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Container(width: 96, height: 10, decoration: BoxDecoration(color: ink, borderRadius: BorderRadius.circular(3))),
            const SizedBox(height: 4),
            Container(width: 72, height: 9, decoration: BoxDecoration(color: accent, borderRadius: BorderRadius.circular(3))),
            const SizedBox(height: 10),
            Expanded(
              child: arch == 'luxury_arch'
                  ? Container(
                      width: double.infinity,
                      decoration: BoxDecoration(
                        color: surface,
                        borderRadius: const BorderRadius.vertical(top: Radius.circular(60), bottom: Radius.circular(8)),
                        border: Border.all(color: accent),
                      ),
                    )
                  : arch == 'kpi_executive'
                      ? Row(
                          children: [
                            for (int i = 0; i < 3; i++)
                              Expanded(
                                child: Container(
                                  margin: EdgeInsets.only(right: i < 2 ? 4 : 0),
                                  decoration: BoxDecoration(color: surface, borderRadius: BorderRadius.circular(7)),
                                ),
                              ),
                          ],
                        )
                      : Column(
                          children: [
                            Expanded(
                              child: Container(
                                width: double.infinity,
                                decoration: BoxDecoration(
                                  color: surface,
                                  borderRadius: BorderRadius.circular(arch == 'brutalist_pop' ? 4 : 9),
                                  border: arch == 'brutalist_pop' ? Border.all(color: Colors.black, width: 1.5) : null,
                                ),
                              ),
                            ),
                            const SizedBox(height: 5),
                            Expanded(
                              child: Container(
                                width: double.infinity,
                                decoration: BoxDecoration(
                                  color: accent.withValues(alpha: 0.2),
                                  borderRadius: BorderRadius.circular(arch == 'brutalist_pop' ? 4 : 9),
                                ),
                              ),
                            ),
                          ],
                        ),
            ),
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              height: 14,
              decoration: BoxDecoration(
                gradient: LinearGradient(colors: [accent, accent2]),
                borderRadius: BorderRadius.circular(arch == 'brutalist_pop' ? 4 : 99),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTemplatesTab() {
    final brand = _activeBrand();
    final storyId = (brand?['storyTemplateId'] ?? 'energetic-trimix-3d').toString();
    final feedId = (brand?['feedTemplateId'] ?? 'energetic-trimix-3d').toString();
    final recCat = (brand?['deepProfile']?['recommendedCategory'] ?? brand?['templateCategory'] ?? '').toString();

    final q = _tplQuery.trim().toLowerCase();
    final filtered = _templates.where((raw) {
      final t = raw as Map<String, dynamic>;
      if (_tplCategory != 'all' && (t['category'] ?? '').toString() != _tplCategory) return false;
      if (q.isNotEmpty) {
        final hay = '${t['name']} ${t['category']} ${t['badge']} ${t['tagline']} ${t['archetype']}'.toLowerCase();
        if (!hay.contains(q)) return false;
      }
      return true;
    }).toList();

    String resolveLabel(String id) {
      if (id.startsWith('mix:')) return 'Mix Variado (${id.substring(4)})';
      final found = _templates.cast<Map<String, dynamic>?>().firstWhere((x) => x?['id'] == id, orElse: () => null);
      return (found?['name'] ?? id).toString();
    }

    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          children: [
            Expanded(
              child: Text('Galería de Modelos (${_templates.length})', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
            ),
            TextButton.icon(
              onPressed: () {
                final mixVal = 'mix:$_tplCategory';
                _saveBrandTemplates({
                  'templateCategory': _tplCategory == 'all' ? 'energeticos' : _tplCategory,
                  'storyTemplateId': mixVal,
                  'feedTemplateId': mixVal,
                });
              },
              icon: const Icon(Icons.shuffle, size: 16),
              label: const Text('Mix', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
            ),
          ],
        ),
        Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: const Color(0xFFFFF0F7),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: const Color(0xFFEC4899)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('📱 Historias (9:16): ${resolveLabel(storyId)}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
              const SizedBox(height: 2),
              Text('🖼️ Feed (4:5): ${resolveLabel(feedId)}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
            ],
          ),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            ChoiceChip(
              label: const Text('📱 Historias 9:16'),
              selected: _tplFormat == 'story',
              onSelected: (_) => setState(() => _tplFormat = 'story'),
            ),
            const SizedBox(width: 8),
            ChoiceChip(
              label: const Text('🖼️ Feed 4:5'),
              selected: _tplFormat == 'feed',
              onSelected: (_) => setState(() => _tplFormat = 'feed'),
            ),
          ],
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _tplSearchCtrl,
          onChanged: (v) => setState(() => _tplQuery = v),
          decoration: const InputDecoration(
            hintText: 'Buscar modelo: startup, sport, lujo, oferta...',
            prefixIcon: Icon(Icons.search, size: 18),
            isDense: true,
            border: OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 10),
        SizedBox(
          height: 38,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: [
              Padding(
                padding: const EdgeInsets.only(right: 6),
                child: ChoiceChip(
                  label: Text('Todas (${_templates.length})', style: const TextStyle(fontSize: 11.5)),
                  selected: _tplCategory == 'all',
                  onSelected: (_) => setState(() => _tplCategory = 'all'),
                ),
              ),
              for (final rawCat in _templateCategories)
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(
                      '${rawCat['icon']} ${rawCat['name']}${recCat == rawCat['id'] ? ' ★' : ''}',
                      style: const TextStyle(fontSize: 11.5),
                    ),
                    selected: _tplCategory == rawCat['id'],
                    onSelected: (_) => setState(() => _tplCategory = rawCat['id'].toString()),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        if (_templates.isEmpty)
          const Padding(
            padding: EdgeInsets.all(24),
            child: Center(child: CircularProgressIndicator()),
          )
        else
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              crossAxisSpacing: 10,
              mainAxisSpacing: 10,
              childAspectRatio: 0.57,
            ),
            itemCount: filtered.length,
            itemBuilder: (ctx, idx) {
              final t = filtered[idx] as Map<String, dynamic>;
              final id = t['id'].toString();
              final isStorySel = storyId == id;
              final isFeedSel = feedId == id;
              return Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: (isStorySel || isFeedSel) ? const Color(0xFFEC4899) : const Color(0x2218181B),
                    width: (isStorySel || isFeedSel) ? 2 : 1,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildMiniTemplateVisual(t, _tplFormat == 'story'),
                    const SizedBox(height: 6),
                    Text((t['name'] ?? '').toString(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w900)),
                    Text((t['tagline'] ?? '').toString(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 10, color: Colors.black54)),
                    const Spacer(),
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: isStorySel ? const Color(0xFFEC4899) : const Color(0xFFFCE7F3),
                              foregroundColor: isStorySel ? Colors.white : const Color(0xFFBE185D),
                              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
                              minimumSize: const Size(0, 28),
                            ),
                            onPressed: () => _saveBrandTemplates({'storyTemplateId': id}),
                            child: Text(isStorySel ? '✓ Hist.' : 'Hist.', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800)),
                          ),
                        ),
                        const SizedBox(width: 4),
                        Expanded(
                          child: FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: isFeedSel ? const Color(0xFF111827) : const Color(0xFFF1F5F9),
                              foregroundColor: isFeedSel ? Colors.white : const Color(0xFF111827),
                              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
                              minimumSize: const Size(0, 28),
                            ),
                            onPressed: () => _saveBrandTemplates({'feedTemplateId': id}),
                            child: Text(isFeedSel ? '✓ Feed' : 'Feed', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800)),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
      ],
    );
  }

  Widget _buildFacebookStyleDrawer() {
    final isUnlimited = _plan?['isUnlimited'] == true;
    final userName = (_user?['name'] ?? 'Visitante').toString();
    final userEmail = (_user?['email'] ?? 'Inicia sesión para guardar').toString();
    final planName = isUnlimited ? '👑 Admin Ilimitado (Sin Cobro)' : (_plan?['name'] ?? 'Demo Gratis').toString();

    return Drawer(
      backgroundColor: const Color(0xFFFFF9FC),
      child: SafeArea(
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: const BoxDecoration(
                gradient: LinearGradient(colors: [Color(0xFFFFE4F2), Color(0xFFF3E8FF)]),
                border: Border(bottom: BorderSide(color: Color(0x2218181B))),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Image.asset('assets/logo_trimix_full.png', height: 30),
                  const SizedBox(height: 12),
                  Text(userName, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900)),
                  Text(userEmail, style: const TextStyle(fontSize: 12, color: Colors.black54)),
                  const SizedBox(height: 8),
                  Chip(label: Text(planName, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800))),
                ],
              ),
            ),
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 14, 16, 4),
              child: Text('PASO A PASO · TRIMIX META', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: Colors.black54)),
            ),
            ListTile(
              leading: const Icon(Icons.link),
              title: const Text('Paso 1 · Conectar Meta y Analizar', style: TextStyle(fontWeight: FontWeight.w700)),
              onTap: () {
                Navigator.pop(context);
                setState(() => _tabIndex = 3);
              },
            ),
            ListTile(
              leading: const Icon(Icons.grid_view_rounded),
              title: const Text('Paso 2 · Elegir Modelo (60 Diseños)', style: TextStyle(fontWeight: FontWeight.w700)),
              onTap: () {
                Navigator.pop(context);
                setState(() => _tabIndex = 1);
              },
            ),
            ListTile(
              leading: const Icon(Icons.auto_awesome),
              title: const Text('Paso 3 · Crear y Subir (3 Historias + 1 Reel)', style: TextStyle(fontWeight: FontWeight.w700)),
              onTap: () {
                Navigator.pop(context);
                setState(() => _tabIndex = 0);
              },
            ),
            ListTile(
              leading: const Icon(Icons.workspace_premium),
              title: const Text('Planes Meta', style: TextStyle(fontWeight: FontWeight.w700)),
              onTap: () {
                Navigator.pop(context);
                setState(() => _tabIndex = 2);
              },
            ),
            const Divider(),
            ListTile(
              leading: const Icon(Icons.person_outline),
              title: const Text('Mi Cuenta / Iniciar con Google', style: TextStyle(fontWeight: FontWeight.w700)),
              onTap: () {
                Navigator.pop(context);
                _openAccountDialog();
              },
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final manifest = _activeJob?['manifest'] as Map<String, dynamic>?;
    final stories = (manifest?['stories'] as List<dynamic>?) ?? [];
    final feedFlyer = manifest?['feedFlyer'] as Map<String, dynamic>?;

    return Scaffold(
      drawer: _buildFacebookStyleDrawer(),
      appBar: AppBar(
        backgroundColor: const Color(0xFFFFF9FC),
        surfaceTintColor: const Color(0xFFFFF9FC),
        title: Image.asset('assets/logo_trimix_full.png', height: 30),
        actions: [
          IconButton(onPressed: _openAccountDialog, icon: const Icon(Icons.person_outline)),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        backgroundColor: Colors.white,
        indicatorColor: const Color(0xFFFCE7F3),
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.auto_awesome), label: 'Estudio 3+1'),
          NavigationDestination(icon: Icon(Icons.grid_view_rounded), label: 'Modelos'),
          NavigationDestination(icon: Icon(Icons.workspace_premium), label: 'Planes'),
          NavigationDestination(icon: Icon(Icons.link), label: 'Conectar'),
        ],
      ),
      body: SafeArea(
        child: _tabIndex == 0
            ? ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  _buildHero3dBanner(),
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 8,
                    children: [
                      FilterChip(label: const Text('Instagram'), selected: _chkIg, selectedColor: const Color(0xFFFCE7F3), onSelected: (v) => setState(() => _chkIg = v)),
                      FilterChip(label: const Text('Facebook'), selected: _chkFb, selectedColor: const Color(0xFFFCE7F3), onSelected: (v) => setState(() => _chkFb = v)),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: _busy ? null : () => _launchBatch('preview'),
                          child: const Text('Vista Previa Gratis'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                          onPressed: _busy ? null : () => _launchBatch('publish'),
                          child: const Text('Publicar 3+1'),
                        ),
                      ),
                    ],
                  ),
                  if (stories.isNotEmpty || feedFlyer != null) ...[
                    const SizedBox(height: 18),
                    const Text('Tus Diseños Generados', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900)),
                    if (manifest?['featuredProduct'] != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          '📦 Producto de hoy: ${manifest!['featuredProduct']['name']}',
                          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: Color(0xFFEC4899)),
                        ),
                      ),
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 250,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        children: [
                          for (final s in stories)
                            Padding(
                              padding: const EdgeInsets.only(right: 12),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(18),
                                child: Image.network('$_apiBase/api/batches/${_activeJob!['id']}/${s['fileName']}', fit: BoxFit.cover),
                              ),
                            ),
                          if (feedFlyer != null)
                            ClipRRect(
                              borderRadius: BorderRadius.circular(18),
                              child: Image.network('$_apiBase/api/batches/${_activeJob!['id']}/${feedFlyer['fileName']}', fit: BoxFit.cover),
                            ),
                        ],
                      ),
                    ),
                    if ((manifest?['caption'] ?? '').toString().isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: const Color(0xFFEC4899)),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('🔥 Descripción animada del post:', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w900)),
                            const SizedBox(height: 6),
                            Text((manifest?['caption'] ?? '').toString(), style: const TextStyle(fontSize: 12, height: 1.4)),
                          ],
                        ),
                      ),
                    ],
                  ],
                ],
              )
            : _tabIndex == 1
                ? _buildTemplatesTab()
                : _tabIndex == 2
                    ? ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const Text('Suscripción Mercado Pago', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 6),
                      const Text('Elige suscripción mensual automática o pago por 1 mes.', style: TextStyle(color: Colors.black54)),
                      const SizedBox(height: 14),
                      for (final p in _plans.where((x) => x['id'] != 'trial'))
                        Container(
                          margin: const EdgeInsets.only(bottom: 14),
                          padding: const EdgeInsets.all(18),
                          decoration: BoxDecoration(
                            color: p['id'] == 'pro' ? const Color(0xFFFFF0F7) : Colors.white,
                            borderRadius: BorderRadius.circular(22),
                            border: Border.all(color: p['id'] == 'pro' ? const Color(0xFFEC4899) : const Color(0xFF18181B), width: 1.5),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text((p['name'] ?? '').toString(), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                                  Chip(label: Text((p['billingLabel'] ?? '').toString())),
                                ],
                              ),
                              const SizedBox(height: 8),
                              for (final f in (p['features'] as List<dynamic>?) ?? [])
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 4),
                                  child: Text('✦ $f', style: const TextStyle(fontSize: 13)),
                                ),
                              const SizedBox(height: 10),
                              Row(
                                children: [
                                  Expanded(
                                    child: FilledButton(
                                      style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                                      onPressed: () => _checkoutPlanWithMercadoPago(p['id'] as String, 'subscription'),
                                      child: const Text('Suscripción'),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: OutlinedButton(
                                      onPressed: () => _checkoutPlanWithMercadoPago(p['id'] as String, 'one_time'),
                                      child: const Text('1 Mes Único'),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const Text('1. Análisis Profundo de tu Perfil y Contenido', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 4),
                      const Text('Lee automáticamente tu Página Meta conectada (posts, bio, categoría y ofertas) + web opcional.', style: TextStyle(fontSize: 12, color: Colors.black54)),
                      const SizedBox(height: 8),
                      TextField(controller: _anSourceCtrl, decoration: const InputDecoration(labelText: '@usuario o link web adicional (opcional)')),
                      TextField(controller: _anNameCtrl, decoration: const InputDecoration(labelText: 'Nombre de tu marca (opcional)')),
                      TextField(controller: _anNicheCtrl, decoration: const InputDecoration(labelText: 'Rubro o servicio principal (opcional)')),
                      const SizedBox(height: 10),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                        onPressed: _busy ? null : _analyzeBrand,
                        child: const Text('🧠 Analizar Perfil y Contenido Profundo'),
                      ),
                      _buildDeepProfileCard(),
                      _buildContentAnglesSection(),
                      const Divider(height: 32),
                      Row(
                        children: [
                          const Expanded(
                            child: Text('2. Conecta tu cuenta Meta (Solo OAuth)', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                          ),
                          IconButton(
                            tooltip: 'Actualizar estado',
                            onPressed: _refreshSession,
                            icon: const Icon(Icons.refresh),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Autoriza oficialmente con Meta OAuth sin ingresar contraseñas. Detectaremos tus Páginas de Facebook y te mostraremos cuáles sirven.',
                        style: TextStyle(fontSize: 12, color: Colors.black54),
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          FilledButton.icon(
                            style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                            onPressed: () => _connectPlatformSmart('instagram'),
                            icon: const Icon(Icons.camera_alt_outlined, size: 18),
                            label: const Text('Conectar Instagram (OAuth)'),
                          ),
                          FilledButton.icon(
                            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF18181B)),
                            onPressed: () => _connectPlatformSmart('facebook'),
                            icon: const Icon(Icons.facebook, size: 18),
                            label: const Text('Conectar Facebook (OAuth)'),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      _buildOAuthBadgesAndSwitcher(),
                      _buildCompatibilityAndRequirementsCard(),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        children: [
                          FilterChip(
                            label: const Text('Instagram'),
                            selected: _chkIg,
                            onSelected: (v) => setState(() => _chkIg = v),
                          ),
                          FilterChip(
                            label: const Text('Facebook / Meta'),
                            selected: _chkFb,
                            onSelected: (v) => setState(() => _chkFb = v),
                          ),
                        ],
                      ),
                      if (_statusMsg.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Text(_statusMsg, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFFEC4899))),
                        ),
                      const Divider(height: 28),
                      SwitchListTile(title: const Text('Publicar automáticamente todos los días'), value: _schedEnabled, onChanged: (v) => setState(() => _schedEnabled = v)),
                      TextField(controller: _schedTimeCtrl, decoration: const InputDecoration(labelText: 'Hora diaria (HH:MM)')),
                    ],
                  ),
      ),
    );
  }
}
