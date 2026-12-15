import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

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

class _TrimixHomeScreenState extends State<TrimixHomeScreen> with SingleTickerProviderStateMixin {
  int _tabIndex = 0;
  String _apiBase = kDefaultTrimixApi;
  String _token = '';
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
  bool _chkTk = false;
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
  final TextEditingController _tkUserCtrl = TextEditingController();
  final TextEditingController _tkPassCtrl = TextEditingController();
  final TextEditingController _schedTimeCtrl = TextEditingController(text: '11:00');

  @override
  void initState() {
    super.initState();
    _floatCtrl = AnimationController(vsync: this, duration: const Duration(seconds: 3))..repeat(reverse: true);
    _bootstrap();
  }

  @override
  void dispose() {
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
    _tkUserCtrl.dispose();
    _tkPassCtrl.dispose();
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
    final customApi = prefs.getString('trimix_api');
    if (customApi != null && customApi.isNotEmpty) _apiBase = customApi;
    await Future.wait([_loadPlans(), _refreshSession()]);
  }

  Future<void> _loadPlans() async {
    try {
      final resp = await http.get(Uri.parse('$_apiBase/api/plans')).timeout(const Duration(seconds: 8));
      final json = jsonDecode(resp.body) as Map<String, dynamic>;
      if (json['ok'] == true && mounted) {
        setState(() => _plans = (json['plans'] as List<dynamic>?) ?? []);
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

  Future<void> _openAccountDialog() async {
    final nameCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    String errMsg = '';

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Tu Cuenta Trimix', style: TextStyle(fontWeight: FontWeight.w900)),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_user != null && _user!['email'] != null)
                  Chip(label: Text('${_user!['email']} · ${(_plan?['name'] ?? 'Demo').toString()}')),
                TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Nombre (al registrarte)')),
                TextField(controller: emailCtrl, decoration: const InputDecoration(labelText: 'Correo electrónico')),
                TextField(controller: passCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña')),
                if (errMsg.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(errMsg, style: const TextStyle(color: Colors.red, fontSize: 12)),
                  ),
              ],
            ),
          ),
          actions: [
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
              child: const Text('Iniciar Sesión'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
              onPressed: () async {
                final resp = await http.post(
                  Uri.parse('$_apiBase/api/auth/register'),
                  headers: {'Content-Type': 'application/json'},
                  body: jsonEncode({
                    'name': nameCtrl.text.trim(),
                    'email': emailCtrl.text.trim(),
                    'password': passCtrl.text,
                  }),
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

  Future<void> _selectPlan(String planId) async {
    if (_token.isEmpty) {
      await _openAccountDialog();
      if (_token.isEmpty) return;
    }
    final resp = await http.post(
      Uri.parse('$_apiBase/api/auth/plan'),
      headers: _headers(),
      body: jsonEncode({'planId': planId}),
    );
    final j = jsonDecode(resp.body) as Map<String, dynamic>;
    if (!mounted) return;
    if (j['ok'] == true) {
      await _refreshSession();
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Plan actualizado a ${(j['plan']?['name'] ?? planId)}')));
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
          'platform': _chkIg ? 'instagram' : (_chkFb ? 'facebook' : 'tiktok'),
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
    final resp = await http.post(
      Uri.parse('$_apiBase/api/brands/$_activeBrandId/credentials'),
      headers: _headers(),
      body: jsonEncode({
        'facebook': {
          if (_fbEmailCtrl.text.trim().isNotEmpty) 'email': _fbEmailCtrl.text.trim(),
          if (_fbPassCtrl.text.isNotEmpty) 'password': _fbPassCtrl.text,
          'pageName': _fbPageCtrl.text.trim(),
        },
        'instagram': {
          if (_igUserCtrl.text.trim().isNotEmpty) 'username': _igUserCtrl.text.trim(),
          if (_igPassCtrl.text.isNotEmpty) 'password': _igPassCtrl.text,
          'viaMetaSuite': _igViaMeta,
        },
        'tiktok': {
          if (_tkUserCtrl.text.trim().isNotEmpty) 'username': _tkUserCtrl.text.trim(),
          if (_tkPassCtrl.text.isNotEmpty) 'password': _tkPassCtrl.text,
        },
      }),
    );
    final j = jsonDecode(resp.body) as Map<String, dynamic>;
    _fbPassCtrl.clear();
    _igPassCtrl.clear();
    _tkPassCtrl.clear();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(j['ok'] == true ? 'Cuentas conectadas de forma segura.' : (j['error'] ?? 'Error').toString())),
    );
  }

  Future<void> _launchBatch(String mode) async {
    final targets = <String>[
      if (_chkIg) 'instagram',
      if (_chkFb) 'facebook',
      if (_chkTk) 'tiktok',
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
          _statusMsg = (j['error'] ?? 'Actualiza tu plan para continuar').toString();
          if (j['recommendedPlan'] != null) _tabIndex = 1;
        });
      }
    } catch (e) {
      setState(() {
        _busy = false;
        _statusMsg = 'Error al conectar: $e';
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
        setState(() {
          _activeJob = job;
          _statusMsg = st == 'completed' ? '✅ ¡Lote 3+1 listo!' : 'Procesando...';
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

  @override
  Widget build(BuildContext context) {
    final manifest = _activeJob?['manifest'] as Map<String, dynamic>?;
    final stories = (manifest?['stories'] as List<dynamic>?) ?? [];
    final feedFlyer = manifest?['feedFlyer'] as Map<String, dynamic>?;

    return Scaffold(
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
                      FilterChip(label: const Text('TikTok'), selected: _chkTk, selectedColor: const Color(0xFFFCE7F3), onSelected: (v) => setState(() => _chkTk = v)),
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
                      const Text('Elige tu Plan Trimix', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 6),
                      const Text('El valor depende de las redes que conectes y si incluyes Video Reels diarios.', style: TextStyle(color: Colors.black54)),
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
                              SizedBox(
                                width: double.infinity,
                                child: FilledButton(
                                  style: FilledButton.styleFrom(backgroundColor: const Color(0xFF111827)),
                                  onPressed: () => _selectPlan(p['id'] as String),
                                  child: Text(_plan?['id'] == p['id'] ? 'Plan Activo' : 'Activar ${p['name']}'),
                                ),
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
                      TextField(controller: _anSourceCtrl, decoration: const InputDecoration(labelText: '@usuario o link de tu IG / FB / TikTok / Web')),
                      TextField(controller: _anNameCtrl, decoration: const InputDecoration(labelText: 'Nombre de tu marca')),
                      TextField(controller: _anNicheCtrl, decoration: const InputDecoration(labelText: 'Rubro o servicio principal')),
                      const SizedBox(height: 10),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEC4899)),
                        onPressed: _busy ? null : _analyzeBrand,
                        child: const Text('Analizar Página y Diseñar'),
                      ),
                      const Divider(height: 32),
                      const Text('2. Conecta tus Redes (Meta / IG / TikTok)', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                      TextField(controller: _fbEmailCtrl, decoration: const InputDecoration(labelText: 'Correo Facebook / Meta Suite')),
                      TextField(controller: _fbPassCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña Facebook / Meta Suite')),
                      TextField(controller: _fbPageCtrl, decoration: const InputDecoration(labelText: 'Nombre de Página (opcional)')),
                      TextField(controller: _igUserCtrl, decoration: const InputDecoration(labelText: 'Usuario Instagram')),
                      TextField(controller: _igPassCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña Instagram (si no es página)')),
                      SwitchListTile(title: const Text('Instagram conectado vía Meta Suite'), value: _igViaMeta, onChanged: (v) => setState(() => _igViaMeta = v)),
                      TextField(controller: _tkUserCtrl, decoration: const InputDecoration(labelText: 'Usuario TikTok')),
                      TextField(controller: _tkPassCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña TikTok')),
                      const SizedBox(height: 12),
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFF111827)),
                        onPressed: _saveConnections,
                        child: const Text('Guardar Conexión Segura'),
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
