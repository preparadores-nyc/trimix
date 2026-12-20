import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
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
  const TrimixApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Trimix',
      debugShowCheckedModeBanner: false,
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
  String _activeBrandId = '';
  Map<String, dynamic>? _activeJob;
  Timer? _pollTimer;
  String _statusMsg = 'Analiza tu marca y genera 3 Historias + 1 Video Reel al instante.';
  bool _busy = false;

  late final AnimationController _floatCtrl;

  bool _chkIg = true;
  bool _chkFb = true;
  bool _igViaMeta = true;
  bool _schedEnabled = false;

  final TextEditingController _anSourceCtrl = TextEditingController();
  final TextEditingController _anNameCtrl = TextEditingController();
  final TextEditingController _anNicheCtrl = TextEditingController();
  final TextEditingController _fbEmailCtrl = TextEditingController();
  final TextEditingController _fbPassCtrl = TextEditingController();
  final TextEditingController _fbPageCtrl = TextEditingController();
  final TextEditingController _igUserCtrl = TextEditingController();
  final TextEditingController _igPassCtrl = TextEditingController();
  final TextEditingController _schedTimeCtrl = TextEditingController(text: '11:00');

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
    _fbEmailCtrl.dispose();
    _fbPassCtrl.dispose();
    _fbPageCtrl.dispose();
    _igUserCtrl.dispose();
    _igPassCtrl.dispose();
    _schedTimeCtrl.dispose();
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
      final cfgJ = jsonDecode(cfgR.body) as Map<String, dynamic>;
      final plJ = jsonDecode(plR.body) as Map<String, dynamic>;
      if (!mounted) return;
      setState(() {
        _authConfig = cfgJ;
        if (plJ['ok'] == true) _plans = (plJ['plans'] as List<dynamic>?) ?? [];
      });
    } catch (_) {}
  }

  Future<void> _saveLocalRememberedCreds() async {
    if (_activeBrandId.isEmpty) return;
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('trimix_creds_$_activeBrandId');
    final cur = raw != null ? (jsonDecode(raw) as Map<String, dynamic>) : <String, dynamic>{};
    if (_fbEmailCtrl.text.trim().isNotEmpty) cur['fbEmail'] = _fbEmailCtrl.text.trim();
    if (_fbPassCtrl.text.isNotEmpty && _fbPassCtrl.text != '••••••••') cur['fbPass'] = _fbPassCtrl.text;
    cur['fbPageName'] = _fbPageCtrl.text.trim();
    if (_igUserCtrl.text.trim().isNotEmpty) cur['igUser'] = _igUserCtrl.text.trim();
    if (_igPassCtrl.text.isNotEmpty && _igPassCtrl.text != '••••••••') cur['igPass'] = _igPassCtrl.text;
    cur['igViaMeta'] = _igViaMeta;
    await prefs.setString('trimix_creds_$_activeBrandId', jsonEncode(cur));
  }

  Future<void> _hydrateRememberedCreds() async {
    if (_activeBrandId.isEmpty || !mounted) return;
    final brand = _brands.cast<Map<String, dynamic>?>().firstWhere(
          (b) => b?['id'] == _activeBrandId,
          orElse: () => null,
        );
    final c = (brand?['credentials'] as Map<String, dynamic>?) ?? {};
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('trimix_creds_$_activeBrandId');
    final loc = raw != null ? (jsonDecode(raw) as Map<String, dynamic>) : <String, dynamic>{};

    final fb = (c['facebook'] as Map<String, dynamic>?) ?? {};
    final ig = (c['instagram'] as Map<String, dynamic>?) ?? {};

    if (!mounted) return;
    setState(() {
      if (_fbEmailCtrl.text.isEmpty) _fbEmailCtrl.text = (fb['email'] ?? loc['fbEmail'] ?? '').toString();
      if (_fbPageCtrl.text.isEmpty) _fbPageCtrl.text = (fb['pageName'] ?? loc['fbPageName'] ?? '').toString();
      if (_fbPassCtrl.text.isEmpty) {
        final savedFb = (loc['fbPass'] ?? '').toString();
        _fbPassCtrl.text = savedFb.isNotEmpty ? savedFb : (fb['hasPassword'] == true ? '••••••••' : '');
      }
      if (_igUserCtrl.text.isEmpty) _igUserCtrl.text = (ig['username'] ?? loc['igUser'] ?? '').toString();
      _igViaMeta = ig['viaMetaSuite'] != false;
      if (_igPassCtrl.text.isEmpty) {
        final savedIg = (loc['igPass'] ?? '').toString();
        _igPassCtrl.text = savedIg.isNotEmpty ? savedIg : (ig['hasPassword'] == true ? '••••••••' : '');
      }
    });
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
      await _hydrateRememberedCreds();
    } catch (_) {}
  }

  Future<String?> _signInWithGoogle() async {
    try {
      final webClientId = (_authConfig['googleClientId'] ?? '3357726680-6he2hok3m45vlfm7g8jqju2haei721ss.apps.googleusercontent.com').toString().trim();
      final gs = GoogleSignIn(
        scopes: const ['email', 'profile'],
        serverClientId: webClientId.isNotEmpty ? webClientId : null,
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
      if (_authConfig['appleWebEnabled'] != true && Theme.of(context).platform != TargetPlatform.iOS) {
        return 'Apple Sign-In requiere activar Services ID en Apple Developer Program. Usa Google o correo por ahora.';
      }
      final clientId = (_authConfig['appleClientId'] ?? 'cl.trimix.web').toString();
      final redirectUri = (_authConfig['appleRedirectUri'] ?? '$_apiBase/api/auth/apple/callback').toString();
      final cred = await SignInWithApple.getAppleIDCredential(
        scopes: [AppleIDAuthorizationScopes.email, AppleIDAuthorizationScopes.fullName],
        webAuthenticationOptions: WebAuthenticationOptions(
          clientId: clientId,
          redirectUri: Uri.parse(redirectUri),
        ),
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
                        if (err == null && ctx.mounted) Navigator.pop(ctx);
                        else setS(() => errMsg = err ?? '');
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
                        if (err == null && ctx.mounted) Navigator.pop(ctx);
                        else setS(() => errMsg = err ?? '');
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
      _statusMsg = 'Analizando tu página y diseñando tu identidad...';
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
      setState(() {
        _statusMsg = j['ok'] == true ? '✨ Marca analizada. ¡Ya puedes generar tus 3 Historias + Reel!' : (j['error'] ?? 'Error').toString();
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveConnections() async {
    final platforms = <String>[
      if (_chkIg) 'instagram',
      if (_chkFb) 'facebook',
    ];
    if (platforms.isEmpty) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Activa al menos una red social.')));
      }
      return;
    }
    if (_activeBrandId.isEmpty) {
      await _refreshSession();
    }
    await _saveLocalRememberedCreds();
    setState(() {
      _busy = true;
      _statusMsg = 'Guardando accesos recordados y verificando conexión...';
    });
    try {
      final resp = await http.post(
        Uri.parse('$_apiBase/api/brands/$_activeBrandId/credentials'),
        headers: _headers(),
        body: jsonEncode({
          if (_chkFb)
            'facebook': {
              if (_fbEmailCtrl.text.trim().isNotEmpty) 'email': _fbEmailCtrl.text.trim(),
              if (_fbPassCtrl.text.isNotEmpty && _fbPassCtrl.text != '••••••••') 'password': _fbPassCtrl.text,
              'pageName': _fbPageCtrl.text.trim(),
            },
          if (_chkIg)
            'instagram': {
              if (_igUserCtrl.text.trim().isNotEmpty) 'username': _igUserCtrl.text.trim(),
              if (_igPassCtrl.text.isNotEmpty && _igPassCtrl.text != '••••••••') 'password': _igPassCtrl.text,
              'viaMetaSuite': _chkFb ? _igViaMeta : false,
            },
        }),
      );
      final j = jsonDecode(resp.body) as Map<String, dynamic>;
      if (j['ok'] != true) {
        setState(() {
          _busy = false;
          _statusMsg = (j['error'] ?? 'Error al guardar conexión').toString();
        });
        return;
      }

      final testResp = await http.post(
        Uri.parse('$_apiBase/api/brands/$_activeBrandId/test-connection'),
        headers: _headers(),
        body: jsonEncode({'platforms': platforms}),
      );
      final tj = jsonDecode(testResp.body) as Map<String, dynamic>;
      if (tj['ok'] == true && tj['job'] != null) {
        _activeJob = tj['job'] as Map<String, dynamic>;
        _pollJob(_activeJob!['id'] as String);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Probando conexión segura en segundo plano...')),
          );
        }
      } else {
        setState(() {
          _busy = false;
          _statusMsg = 'Conexión guardada.';
        });
      }
    } catch (e) {
      setState(() {
        _busy = false;
        _statusMsg = 'Error conectando redes: $e';
      });
    }
  }

  Future<void> _connectPlatformSmart(String platform) async {
    if (_activeBrandId.isEmpty) await _refreshSession();
    final oauth = (_authConfig['oauth'] as Map<String, dynamic>?) ?? {};
    final enabled = platform == 'facebook'
        ? oauth['facebookEnabled'] == true
        : (platform == 'instagram' && oauth['instagramEnabled'] == true);
    if (enabled) {
      final tokenParam = _token.isNotEmpty ? '&token=${Uri.encodeQueryComponent(_token)}' : '';
      final url = '$_apiBase/api/oauth/$platform/start?brandId=${Uri.encodeQueryComponent(_activeBrandId)}&channel=mobile$tokenParam';
      setState(() {
        if (platform == 'instagram') _chkIg = true;
        if (platform == 'facebook') _chkFb = true;
        _statusMsg = 'Abriendo autorización oficial de ${platform.toUpperCase()}...';
      });
      await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      return;
    }
    await _openDirectConnectModal(platform);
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
    final hasAnyOAuth = fb['oauthConnected'] == true || ig['oauthConnected'] == true;

    String badgeLabel(Map<String, dynamic> c, String def) {
      if (c['oauthConnected'] == true) {
        return 'OAuth · ${(c['oauthPageName'] ?? c['oauthUsername'] ?? 'Conectada').toString()}';
      }
      if (c['hasSession'] == true) return 'Sesión Activa';
      if (c['configured'] == true) return 'Recordada';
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
          const SizedBox(height: 6),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFFF0FDF4),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFF22C55E)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: pages.isNotEmpty
                      ? DropdownButtonFormField<String>(
                          value: fb['oauthPageId']?.toString(),
                          isExpanded: true,
                          decoration: const InputDecoration(labelText: 'Página Meta OAuth', isDense: true, border: InputBorder.none),
                          items: [
                            for (final p in pages)
                              DropdownMenuItem(
                                value: p['id'].toString(),
                                child: Text('${p['name']}${p['igUsername'] != null && p['igUsername'].toString().isNotEmpty ? ' · ${p['igUsername']}' : ''}', overflow: TextOverflow.ellipsis),
                              ),
                          ],
                          onChanged: (pageId) async {
                            if (pageId == null || _activeBrandId.isEmpty) return;
                            await http.post(
                              Uri.parse('$_apiBase/api/brands/$_activeBrandId/oauth/select-page'),
                              headers: _headers(),
                              body: jsonEncode({'pageId': pageId}),
                            );
                            await _refreshSession();
                          },
                        )
                      : const Text('Sesión OAuth oficial activa', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: Color(0xFF166534))),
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
          ),
        ],
      ],
    );
  }

  Future<void> _openDirectConnectModal(String platform) async {
    if (_activeBrandId.isEmpty) await _refreshSession();
    setState(() {
      if (platform == 'instagram') {
        _chkIg = true;
        if (!_chkFb) _igViaMeta = false;
      } else {
        _chkFb = true;
      }
    });

    final userCtrl = TextEditingController(
      text: platform == 'instagram' ? _igUserCtrl.text : _fbEmailCtrl.text,
    );
    final passCtrl = TextEditingController(
      text: platform == 'instagram' ? _igPassCtrl.text : _fbPassCtrl.text,
    );
    final typeCtrl = TextEditingController();
    String sessionId = '';
    String modalMsg = 'Abriendo ventana oficial...';
    Uint8List? frameBytes;
    bool connectedDone = false;
    Timer? modalTimer;

    try {
      final startResp = await http.post(
        Uri.parse('$_apiBase/api/connect/start'),
        headers: _headers(),
        body: jsonEncode({
          'brandId': _activeBrandId,
          'platform': platform,
          'useSuite': platform == 'facebook' && _fbPageCtrl.text.trim().isNotEmpty,
        }),
      );
      final sj = jsonDecode(startResp.body) as Map<String, dynamic>;
      if (sj['ok'] == true && sj['session'] != null) {
        sessionId = (sj['session']['id'] ?? '').toString();
        modalMsg = (sj['session']['message'] ?? modalMsg).toString();
        connectedDone = sj['session']['connected'] == true;
      } else {
        modalMsg = (sj['error'] ?? 'No se pudo abrir la ventana').toString();
      }
    } catch (e) {
      modalMsg = 'Error: $e';
    }
    if (!mounted) return;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) {
          Future<void> pullFrameAndState() async {
            if (sessionId.isEmpty) return;
            try {
              final stR = await http.get(Uri.parse('$_apiBase/api/connect/$sessionId'), headers: _headers());
              final frR = await http.get(Uri.parse('$_apiBase/api/connect/$sessionId/frame'), headers: _headers());
              if (!ctx.mounted) return;
              final stJ = jsonDecode(stR.body) as Map<String, dynamic>;
              final sess = stJ['session'] as Map<String, dynamic>?;
              setS(() {
                if (frR.statusCode == 200 && frR.bodyBytes.isNotEmpty) frameBytes = frR.bodyBytes;
                if (sess != null) {
                  modalMsg = (sess['message'] ?? modalMsg).toString();
                  if (sess['connected'] == true && !connectedDone) {
                    connectedDone = true;
                    modalTimer?.cancel();
                    _refreshSession();
                    Future.delayed(const Duration(milliseconds: 900), () {
                      if (ctx.mounted) Navigator.pop(ctx);
                    });
                  }
                }
              });
            } catch (_) {}
          }

          modalTimer ??= Timer.periodic(const Duration(milliseconds: 950), (_) => pullFrameAndState());

          return Dialog(
            insetPadding: const EdgeInsets.all(12),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Conectar ${platform == 'instagram' ? 'Instagram' : 'Facebook / Meta'}',
                            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                          ),
                        ),
                        IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close)),
                      ],
                    ),
                    Text(modalMsg, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: connectedDone ? Colors.green : const Color(0xFFEC4899))),
                    const SizedBox(height: 8),
                    TextField(controller: userCtrl, decoration: const InputDecoration(labelText: 'Usuario / Correo', isDense: true)),
                    TextField(controller: passCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña (se recordará)', isDense: true)),
                    const SizedBox(height: 6),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                      onPressed: sessionId.isEmpty
                          ? null
                          : () async {
                              if (platform == 'instagram') {
                                _igUserCtrl.text = userCtrl.text.trim();
                                _igPassCtrl.text = passCtrl.text;
                                _igViaMeta = false;
                              } else {
                                _fbEmailCtrl.text = userCtrl.text.trim();
                                _fbPassCtrl.text = passCtrl.text;
                              }
                              await _saveLocalRememberedCreds();
                              await http.post(
                                Uri.parse('$_apiBase/api/connect/$sessionId/autofill'),
                                headers: _headers(),
                                body: jsonEncode({'username': userCtrl.text.trim(), 'password': passCtrl.text, 'pageName': _fbPageCtrl.text.trim()}),
                              );
                              await pullFrameAndState();
                            },
                      child: const Text('Entrar y Recordar'),
                    ),
                    const SizedBox(height: 8),
                    Container(
                      height: 300,
                      decoration: BoxDecoration(color: const Color(0xFF111827), borderRadius: BorderRadius.circular(12)),
                      clipBehavior: Clip.antiAlias,
                      child: frameBytes == null
                          ? const Center(child: CircularProgressIndicator())
                          : LayoutBuilder(
                              builder: (c2, box) => GestureDetector(
                                onTapUp: (d) async {
                                  if (sessionId.isEmpty || box.maxWidth <= 0 || box.maxHeight <= 0) return;
                                  final xNorm = (d.localPosition.dx / box.maxWidth).clamp(0.01, 0.99);
                                  final yNorm = (d.localPosition.dy / box.maxHeight).clamp(0.01, 0.99);
                                  await http.post(
                                    Uri.parse('$_apiBase/api/connect/$sessionId/click'),
                                    headers: _headers(),
                                    body: jsonEncode({'xNorm': xNorm, 'yNorm': yNorm}),
                                  );
                                  await pullFrameAndState();
                                },
                                child: Image.memory(frameBytes!, fit: BoxFit.fill, width: box.maxWidth, height: box.maxHeight, gaplessPlayback: true),
                              ),
                            ),
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Expanded(child: TextField(controller: typeCtrl, decoration: const InputDecoration(hintText: 'Texto o código 2FA...', isDense: true))),
                        TextButton(
                          onPressed: () async {
                            final txt = typeCtrl.text;
                            if (sessionId.isEmpty || txt.isEmpty) return;
                            typeCtrl.clear();
                            await http.post(Uri.parse('$_apiBase/api/connect/$sessionId/type'), headers: _headers(), body: jsonEncode({'text': txt}));
                            await pullFrameAndState();
                          },
                          child: const Text('Enviar'),
                        ),
                        TextButton(
                          onPressed: () async {
                            if (sessionId.isEmpty) return;
                            await http.post(Uri.parse('$_apiBase/api/connect/$sessionId/type'), headers: _headers(), body: jsonEncode({'key': 'Enter'}));
                            await pullFrameAndState();
                          },
                          child: const Text('Enter'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );

    modalTimer?.cancel();
    if (sessionId.isNotEmpty) {
      unawaited(http.delete(Uri.parse('$_apiBase/api/connect/$sessionId'), headers: _headers()));
    }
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
          if (j['recommendedPlan'] != null) _tabIndex = 1;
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
              title: const Text('Paso 1 · Conectar Meta y Requisitos', style: TextStyle(fontWeight: FontWeight.w700)),
              onTap: () {
                Navigator.pop(context);
                setState(() => _tabIndex = 2);
              },
            ),
            ListTile(
              leading: const Icon(Icons.auto_awesome),
              title: const Text('Paso 2 · Crear y Subir (3 Historias + 1 Reel)', style: TextStyle(fontWeight: FontWeight.w700)),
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
                setState(() => _tabIndex = 1);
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
                  ],
                ],
              )
            : _tabIndex == 1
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
                      const Text('1. Analiza tu Página Automáticamente', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 8),
                      TextField(controller: _anSourceCtrl, decoration: const InputDecoration(labelText: '@usuario o link de tu Instagram / Facebook / Web')),
                      TextField(controller: _anNameCtrl, decoration: const InputDecoration(labelText: 'Nombre de tu marca')),
                      TextField(controller: _anNicheCtrl, decoration: const InputDecoration(labelText: 'Rubro o servicio principal')),
                      const SizedBox(height: 10),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                        onPressed: _busy ? null : _analyzeBrand,
                        child: const Text('Analizar Página y Diseñar'),
                      ),
                      const Divider(height: 32),
                      const Text('2. Conecta tus Redes Meta en 1 Clic', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 6),
                      const Text('Autoriza por OAuth oficial (Meta/IG) o abre acceso directo con usuario y clave. Trimix recuerda tus sesiones.', style: TextStyle(fontSize: 12, color: Colors.black54)),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          FilledButton.icon(
                            style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                            onPressed: () => _connectPlatformSmart('instagram'),
                            icon: const Icon(Icons.camera_alt_outlined, size: 18),
                            label: const Text('Conectar Instagram'),
                          ),
                          FilledButton.icon(
                            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF18181B)),
                            onPressed: () => _connectPlatformSmart('facebook'),
                            icon: const Icon(Icons.facebook, size: 18),
                            label: const Text('Conectar Facebook'),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 4,
                        children: [
                          TextButton(onPressed: () => _openDirectConnectModal('instagram'), child: const Text('Clave IG directa', style: TextStyle(fontSize: 11.5))),
                          TextButton(onPressed: () => _openDirectConnectModal('facebook'), child: const Text('Clave FB directa', style: TextStyle(fontSize: 11.5))),
                        ],
                      ),
                      _buildOAuthBadgesAndSwitcher(),
                      _buildCompatibilityAndRequirementsCard(),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        children: [
                          FilterChip(
                            label: const Text('Instagram'),
                            selected: _chkIg,
                            onSelected: (v) => setState(() {
                              _chkIg = v;
                              if (v && !_chkFb) _igViaMeta = false;
                            }),
                          ),
                          FilterChip(
                            label: const Text('Facebook / Meta'),
                            selected: _chkFb,
                            onSelected: (v) => setState(() {
                              _chkFb = v;
                              if (!v && _chkIg) _igViaMeta = false;
                            }),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      if (_chkFb) ...[
                        TextField(controller: _fbEmailCtrl, autofillHints: const [AutofillHints.username], decoration: const InputDecoration(labelText: 'Correo o teléfono Facebook / Meta')),
                        TextField(controller: _fbPassCtrl, obscureText: true, autofillHints: const [AutofillHints.password], decoration: const InputDecoration(labelText: 'Contraseña Facebook (se recordará)')),
                        TextField(controller: _fbPageCtrl, decoration: const InputDecoration(labelText: 'Nombre de Página (vacío = perfil personal)')),
                        const SizedBox(height: 8),
                      ],
                      if (_chkIg) ...[
                        if (_chkFb)
                          SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            title: const Text('Publicar Instagram usando Meta Suite'),
                            value: _igViaMeta,
                            onChanged: (v) => setState(() => _igViaMeta = v),
                          ),
                        TextField(controller: _igUserCtrl, autofillHints: const [AutofillHints.username], decoration: const InputDecoration(labelText: 'Usuario Instagram (@tu_cuenta)')),
                        if (!_chkFb || !_igViaMeta)
                          TextField(controller: _igPassCtrl, obscureText: true, autofillHints: const [AutofillHints.password], decoration: const InputDecoration(labelText: 'Contraseña Instagram (se recordará)')),
                        const SizedBox(height: 8),
                      ],
                      const SizedBox(height: 8),
                      FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFF111827)),
                        onPressed: _busy ? null : _saveConnections,
                        icon: const Icon(Icons.lock_outline),
                        label: const Text('Guardar Claves y Probar Acceso'),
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
