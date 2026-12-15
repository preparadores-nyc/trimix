import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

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
        colorSchemeSeed: const Color(0xFFE11D48),
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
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

class _TrimixHomeScreenState extends State<TrimixHomeScreen> {
  int _tabIndex = 0;
  String _serverUrl = 'http://10.0.2.2:3600';
  List<dynamic> _brands = [];
  String _activeBrandId = 'preparadores-nyc';
  Map<String, dynamic>? _activeJob;
  Timer? _pollTimer;
  String _statusMsg = 'Conecta tu servidor Trimix para generar y publicar.';
  bool _busy = false;

  bool _tgtFb = true;
  bool _tgtIg = true;
  bool _tgtTk = true;
  bool _schedEnabled = false;
  final TextEditingController _schedTimeCtrl = TextEditingController(text: '11:00');
  final TextEditingController _serverCtrl = TextEditingController(text: 'http://10.0.2.2:3600');

  // Credenciales
  final TextEditingController _fbEmailCtrl = TextEditingController();
  final TextEditingController _fbPassCtrl = TextEditingController();
  final TextEditingController _fbPageCtrl = TextEditingController();
  final TextEditingController _fbBizCtrl = TextEditingController();
  final TextEditingController _fbAssetCtrl = TextEditingController();
  final TextEditingController _igUserCtrl = TextEditingController();
  final TextEditingController _igPassCtrl = TextEditingController();
  bool _igViaMeta = true;
  final TextEditingController _tkUserCtrl = TextEditingController();
  final TextEditingController _tkPassCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _initPrefs();
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _schedTimeCtrl.dispose();
    _serverCtrl.dispose();
    _fbEmailCtrl.dispose();
    _fbPassCtrl.dispose();
    _fbPageCtrl.dispose();
    _fbBizCtrl.dispose();
    _fbAssetCtrl.dispose();
    _igUserCtrl.dispose();
    _igPassCtrl.dispose();
    _tkUserCtrl.dispose();
    _tkPassCtrl.dispose();
    super.dispose();
  }

  Future<void> _initPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    final savedUrl = prefs.getString('trimix_server_url');
    if (savedUrl != null && savedUrl.isNotEmpty) {
      _serverUrl = savedUrl;
      _serverCtrl.text = savedUrl;
    }
    await _loadBrands();
  }

  Future<void> _saveServerUrl() async {
    final clean = _serverCtrl.text.trim().replaceAll(RegExp(r'/+$'), '');
    if (clean.isEmpty) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('trimix_server_url', clean);
    setState(() => _serverUrl = clean);
    await _loadBrands();
  }

  Future<void> _loadBrands() async {
    try {
      final resp = await http.get(Uri.parse('$_serverUrl/api/brands')).timeout(const Duration(seconds: 8));
      final json = jsonDecode(resp.body) as Map<String, dynamic>;
      if (json['ok'] == true) {
        final list = (json['brands'] as List<dynamic>);
        setState(() {
          _brands = list;
          if (!list.any((b) => b['id'] == _activeBrandId) && list.isNotEmpty) {
            _activeBrandId = list.first['id'] as String;
          }
          _syncBrandForm();
          _statusMsg = 'Conectado a Trimix';
        });
      }
    } catch (e) {
      setState(() => _statusMsg = 'Sin conexión al servidor ($_serverUrl): $e');
    }
  }

  Map<String, dynamic>? _currentBrand() {
    for (final b in _brands) {
      if (b['id'] == _activeBrandId) return b as Map<String, dynamic>;
    }
    return _brands.isNotEmpty ? _brands.first as Map<String, dynamic> : null;
  }

  void _syncBrandForm() {
    final b = _currentBrand();
    if (b == null) return;
    final sc = (b['schedule'] as Map<String, dynamic>?) ?? {};
    _schedEnabled = sc['enabled'] == true;
    _schedTimeCtrl.text = (sc['time'] ?? '11:00').toString();
    final creds = (b['credentials'] as Map<String, dynamic>?) ?? {};
    final fb = (creds['facebook'] as Map<String, dynamic>?) ?? {};
    final ig = (creds['instagram'] as Map<String, dynamic>?) ?? {};
    _fbPageCtrl.text = (fb['pageName'] ?? '').toString();
    _fbBizCtrl.text = (fb['businessId'] ?? '').toString();
    _fbAssetCtrl.text = (fb['assetId'] ?? '').toString();
    _igViaMeta = ig['viaMetaSuite'] != false;
  }

  Future<void> _launchJob(String mode) async {
    final targets = <String>[
      if (_tgtFb) 'facebook',
      if (_tgtIg) 'instagram',
      if (_tgtTk) 'tiktok',
    ];
    setState(() {
      _busy = true;
      _statusMsg = 'Ejecutando Playwright headless ($mode)...';
    });
    try {
      final resp = await http.post(
        Uri.parse('$_serverUrl/api/jobs/run'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'brandId': _activeBrandId, 'mode': mode, 'targets': targets}),
      );
      final json = jsonDecode(resp.body) as Map<String, dynamic>;
      if (json['ok'] == true) {
        _activeJob = json['job'] as Map<String, dynamic>;
        _pollJob(_activeJob!['id'] as String);
      } else {
        setState(() {
          _busy = false;
          _statusMsg = 'Error: ${json['error']}';
        });
      }
    } catch (e) {
      setState(() {
        _busy = false;
        _statusMsg = 'Error: $e';
      });
    }
  }

  void _pollJob(String jobId) {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 2), (t) async {
      try {
        final resp = await http.get(Uri.parse('$_serverUrl/api/jobs/$jobId'));
        final json = jsonDecode(resp.body) as Map<String, dynamic>;
        if (json['ok'] != true) return;
        final job = json['job'] as Map<String, dynamic>;
        final st = (job['status'] ?? '').toString();
        setState(() {
          _activeJob = job;
          _statusMsg = 'Estado: ${st.toUpperCase()}';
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
        title: const Text('Código 2FA requerido'),
        content: TextField(
          controller: ctrl,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(hintText: 'Ingresa el código de 6 dígitos'),
        ),
        actions: [
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(ctrl.text.trim()),
            child: const Text('Enviar código'),
          ),
        ],
      ),
    );
    if (code != null && code.isNotEmpty) {
      await http.post(
        Uri.parse('$_serverUrl/api/jobs/$jobId/2fa'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'code': code}),
      );
      _pollJob(jobId);
    }
  }

  Future<void> _saveCredentials() async {
    final payload = {
      'facebook': {
        if (_fbEmailCtrl.text.trim().isNotEmpty) 'email': _fbEmailCtrl.text.trim(),
        if (_fbPassCtrl.text.isNotEmpty) 'password': _fbPassCtrl.text,
        'pageName': _fbPageCtrl.text.trim(),
        'businessId': _fbBizCtrl.text.trim(),
        'assetId': _fbAssetCtrl.text.trim(),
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
    };
    await http.post(
      Uri.parse('$_serverUrl/api/brands/$_activeBrandId/credentials'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode(payload),
    );
    _fbPassCtrl.clear();
    _igPassCtrl.clear();
    _tkPassCtrl.clear();
    await _loadBrands();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Claves cifradas con AES-256-GCM y guardadas.')),
    );
  }

  Future<void> _saveSchedule() async {
    await http.post(
      Uri.parse('$_serverUrl/api/brands/$_activeBrandId/schedule'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'enabled': _schedEnabled,
        'time': _schedTimeCtrl.text.trim(),
        'timezone': 'America/Santiago',
        'targets': [
          if (_tgtFb) 'facebook',
          if (_tgtIg) 'instagram',
          if (_tgtTk) 'tiktok',
        ],
      }),
    );
    await _loadBrands();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Programación diaria actualizada.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final manifest = _activeJob?['manifest'] as Map<String, dynamic>?;
    final stories = (manifest?['stories'] as List<dynamic>?) ?? [];
    final feedFlyer = manifest?['feedFlyer'] as Map<String, dynamic>?;
    final logs = (_activeJob?['logs'] as List<dynamic>?) ?? [];

    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.white,
        title: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: Image.asset('assets/logo_trimix.png', width: 34, height: 34),
            ),
            const SizedBox(width: 10),
            const Text('Trimix', style: TextStyle(fontWeight: FontWeight.w900)),
          ],
        ),
        actions: [
          if (_brands.isNotEmpty)
            DropdownButton<String>(
              value: _activeBrandId,
              underline: const SizedBox.shrink(),
              items: _brands
                  .map((b) => DropdownMenuItem<String>(
                        value: b['id'] as String,
                        child: Text((b['name'] ?? b['id']).toString()),
                      ))
                  .toList(),
              onChanged: (val) {
                if (val == null) return;
                setState(() {
                  _activeBrandId = val;
                  _syncBrandForm();
                });
              },
            ),
          const SizedBox(width: 12),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.bolt), label: 'Publicar'),
          NavigationDestination(icon: Icon(Icons.lock), label: 'Claves'),
          NavigationDestination(icon: Icon(Icons.settings), label: 'Ajustes'),
        ],
      ),
      body: SafeArea(
        child: _tabIndex == 0
            ? ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Card(
                    color: Colors.white,
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('3 Historias + 1 Reel/Feed (Playwright Oculto)', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                          const SizedBox(height: 6),
                          Text(_statusMsg, style: const TextStyle(color: Colors.black54)),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            children: [
                              FilterChip(label: const Text('Facebook'), selected: _tgtFb, onSelected: (v) => setState(() => _tgtFb = v)),
                              FilterChip(label: const Text('Instagram'), selected: _tgtIg, onSelected: (v) => setState(() => _tgtIg = v)),
                              FilterChip(label: const Text('TikTok'), selected: _tgtTk, onSelected: (v) => setState(() => _tgtTk = v)),
                            ],
                          ),
                          const SizedBox(height: 12),
                          Row(
                            children: [
                              Expanded(
                                child: OutlinedButton(
                                  onPressed: _busy ? null : () => _launchJob('preview'),
                                  child: const Text('Vista Previa 3+1'),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: FilledButton(
                                  onPressed: _busy ? null : () => _launchJob('publish'),
                                  child: const Text('Publicar Ahora'),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  if (stories.isNotEmpty || feedFlyer != null) ...[
                    const SizedBox(height: 12),
                    const Text('Vista Previa Generada', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 8),
                    SizedBox(
                      height: 240,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        children: [
                          for (final s in stories)
                            Padding(
                              padding: const EdgeInsets.only(right: 10),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(14),
                                child: Image.network('$_serverUrl/api/batches/${_activeJob!['id']}/${s['fileName']}', fit: BoxFit.cover),
                              ),
                            ),
                          if (feedFlyer != null)
                            ClipRRect(
                              borderRadius: BorderRadius.circular(14),
                              child: Image.network('$_serverUrl/api/batches/${_activeJob!['id']}/${feedFlyer['fileName']}', fit: BoxFit.cover),
                            ),
                        ],
                      ),
                    ),
                  ],
                  if (logs.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: const Color(0xFF0F172A), borderRadius: BorderRadius.circular(14)),
                      child: Text(logs.join('\n'), style: const TextStyle(color: Colors.white, fontSize: 12)),
                    ),
                  ],
                ],
              )
            : _tabIndex == 1
                ? ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const Text('Claves Cifradas (AES-256-GCM)', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 12),
                      TextField(controller: _fbEmailCtrl, decoration: const InputDecoration(labelText: 'Correo / Teléfono Facebook')),
                      const SizedBox(height: 8),
                      TextField(controller: _fbPassCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña Facebook')),
                      const SizedBox(height: 8),
                      TextField(controller: _fbPageCtrl, decoration: const InputDecoration(labelText: 'Nombre Página Facebook')),
                      const SizedBox(height: 8),
                      TextField(controller: _fbBizCtrl, decoration: const InputDecoration(labelText: 'Meta Business ID (opcional)')),
                      const SizedBox(height: 8),
                      TextField(controller: _fbAssetCtrl, decoration: const InputDecoration(labelText: 'Asset / Page ID (opcional)')),
                      const Divider(height: 28),
                      TextField(controller: _igUserCtrl, decoration: const InputDecoration(labelText: 'Usuario Instagram')),
                      const SizedBox(height: 8),
                      TextField(controller: _igPassCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña Instagram')),
                      SwitchListTile(
                        title: const Text('Publicar Instagram vía Meta Suite'),
                        value: _igViaMeta,
                        onChanged: (v) => setState(() => _igViaMeta = v),
                      ),
                      const Divider(height: 20),
                      TextField(controller: _tkUserCtrl, decoration: const InputDecoration(labelText: 'Usuario / Correo TikTok')),
                      const SizedBox(height: 8),
                      TextField(controller: _tkPassCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña TikTok')),
                      const SizedBox(height: 16),
                      FilledButton(onPressed: _saveCredentials, child: const Text('Guardar Claves Cifradas')),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const Text('Servidor Backend Trimix', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                      const SizedBox(height: 8),
                      TextField(controller: _serverCtrl, decoration: const InputDecoration(labelText: 'URL del Servidor Trimix (Railway o local)')),
                      const SizedBox(height: 10),
                      FilledButton(onPressed: _saveServerUrl, child: const Text('Conectar Servidor')),
                      const Divider(height: 30),
                      const Text('Programación Diaria', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                      SwitchListTile(
                        title: const Text('Activar publicación diaria automática'),
                        value: _schedEnabled,
                        onChanged: (v) => setState(() => _schedEnabled = v),
                      ),
                      TextField(controller: _schedTimeCtrl, decoration: const InputDecoration(labelText: 'Hora diaria (HH:MM, Chile)')),
                      const SizedBox(height: 10),
                      OutlinedButton(onPressed: _saveSchedule, child: const Text('Guardar Programación')),
                    ],
                  ),
      ),
    );
  }
}
