import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'screens/ads_view.dart';
import 'screens/auth_sheet.dart';
import 'screens/chatbot_view.dart';
import 'screens/plans_view.dart';
import 'screens/step_business_view.dart';
import 'screens/step_connect_view.dart';
import 'screens/step_publish_view.dart';
import 'screens/step_style_view.dart';
import 'screens/step_topics_view.dart';
import 'services/trimix_api.dart';
import 'widgets/trimix_ui.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      statusBarBrightness: Brightness.light,
    ),
  );
  runApp(const TrimixApp());
}

class TrimixApp extends StatelessWidget {
  final Locale? previewLocale;
  final TransitionBuilder? previewBuilder;
  final bool offlineTestMode;

  const TrimixApp({
    super.key,
    this.previewLocale,
    this.previewBuilder,
    this.offlineTestMode = false,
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
        colorSchemeSeed: TrimixColors.pink,
        scaffoldBackgroundColor: TrimixColors.bg,
        textTheme: const TextTheme(
          headlineSmall: TextStyle(fontSize: 20, fontWeight: FontWeight.w500, color: TrimixColors.ink, letterSpacing: -0.2),
          titleLarge: TextStyle(fontSize: 18, fontWeight: FontWeight.w500, color: TrimixColors.ink),
          titleMedium: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
          titleSmall: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: TrimixColors.ink),
          bodyLarge: TextStyle(fontSize: 14, fontWeight: FontWeight.w400, color: TrimixColors.ink, height: 1.42),
          bodyMedium: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w400, color: TrimixColors.inkSoft, height: 1.42),
          bodySmall: TextStyle(fontSize: 12, fontWeight: FontWeight.w400, color: TrimixColors.muted, height: 1.38),
          labelLarge: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500, color: TrimixColors.ink),
          labelMedium: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: TrimixColors.muted),
          labelSmall: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: TrimixColors.muted),
        ),
        appBarTheme: const AppBarTheme(
          backgroundColor: TrimixColors.surface,
          foregroundColor: TrimixColors.ink,
          elevation: 0,
          scrolledUnderElevation: 0.5,
          surfaceTintColor: Colors.transparent,
          titleTextStyle: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w500,
            color: TrimixColors.ink,
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: TrimixColors.surface,
          labelStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: TrimixColors.muted),
          hintStyle: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w400, color: TrimixColors.muted),
          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: TrimixColors.border),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: TrimixColors.border),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: const BorderSide(color: TrimixColors.pink, width: 1.5),
          ),
        ),
      ),
      home: TrimixNativeShell(offlineTestMode: offlineTestMode),
    );
  }
}

class TrimixNativeShell extends StatefulWidget {
  final bool offlineTestMode;

  const TrimixNativeShell({super.key, this.offlineTestMode = false});

  @override
  State<TrimixNativeShell> createState() => _TrimixNativeShellState();
}

class _TrimixNativeShellState extends State<TrimixNativeShell> {
  final _api = TrimixApiClient();
  final _scaffoldKey = GlobalKey<ScaffoldState>();

  int _tabIndex = 0; // 0=Conectar, 1=Negocio, 2=Temas, 3=Diseño, 4=Publicar, 5=Planes
  bool _loading = true;
  bool _showSplash = true;
  String _loadError = '';

  bool _isGuest = true;
  Map<String, dynamic>? _user;
  Map<String, dynamic>? _plan;
  List<Map<String, dynamic>> _plans = [];
  List<Map<String, dynamic>> _brands = [];
  String _activeBrandId = '';
  List<String> _selectedChannels = ['instagram', 'facebook'];
  Map<String, dynamic>? _sharedCopyDraft;
  bool _sharedCopyDirty = false;
  Map<String, dynamic>? _workingCalendarDay; // null = general (sin barra); sino {dayOffset, dateKey, label}
  Map<String, dynamic>? _workingDayPreSnapshot;

  List<Map<String, dynamic>> _templates = [];
  List<Map<String, dynamic>> _templateCategories = [];
  List<Map<String, dynamic>> _contentAngles = [];
  List<Map<String, dynamic>> _reelStyles = [
    {
      'id': 'flyer_sync',
      'name': 'Sincronizado con tus Flyers',
      'badge': 'Flyer + Motion',
      'desc': 'Anima tus 3 Historias con movimiento suave, subtítulos cinéticos y cierre CTA.',
    },
    {
      'id': 'cinema_3d',
      'name': 'Animación 3D Cinematográfica',
      'badge': '3D Pixar',
      'desc': 'Mundo 3D real con personaje estilizado, puertas mágicas iluminadas y fuegos artificiales.',
    },
    {
      'id': 'animation_2d',
      'name': 'Animación 2D / Explicativo',
      'badge': 'Animación',
      'desc': 'Personaje 2D animado, íconos ilustrados y tarjetas explicativas.',
    },
  ];

  @override
  void initState() {
    super.initState();
    if (widget.offlineTestMode) {
      _loading = false;
      _showSplash = false;
      _brands = [
        {
          'id': 'demo-page',
          'name': 'Mi Marca',
          'website': '',
          'whatsapp': '',
          'products': <dynamic>[],
          'businessDocs': <dynamic>[],
          'calendar': <dynamic>[],
          'storyTemplateId': 'glass-pink',
          'reelConfig': {'style': 'flyer_sync'},
        }
      ];
      _activeBrandId = 'demo-page';
    } else {
      _bootstrap();
    }
  }

  Map<String, dynamic>? get _activeBrand {
    if (_brands.isEmpty) return null;
    for (final b in _brands) {
      if (b['id']?.toString() == _activeBrandId) return b;
    }
    return _brands.first;
  }

  String get _activeTemplateName {
    final rot = _activeBrand?['templateRotation'];
    if (rot is Map && rot['enabled'] == true) {
      final ids = (rot['templateIds'] as List<dynamic>?) ?? [];
      final cnt = ids.isNotEmpty ? ids.length : _templates.length;
      return 'Rotativo ($cnt plantillas)';
    }
    final tid = (_activeBrand?['storyTemplateId'] ?? 'glass-pink').toString();
    for (final t in _templates) {
      if (t['id']?.toString() == tid) return (t['name'] ?? tid).toString();
    }
    return 'Glass Neon Pink';
  }

  String get _activeReelStyleName {
    final rot = _activeBrand?['reelConfig']?['rotation'];
    if (rot is Map && rot['enabled'] == true) {
      final ids = (rot['styles'] as List<dynamic>?) ?? [];
      final cnt = ids.isNotEmpty ? ids.length : _reelStyles.length;
      return 'Rotativo ($cnt estilos)';
    }
    final rid = (_activeBrand?['reelConfig']?['style'] ?? 'flyer_sync').toString();
    for (final s in _reelStyles) {
      if (s['id']?.toString() == rid) return (s['name'] ?? rid).toString();
    }
    return 'Sincronizado con tus Flyers';
  }

  Future<void> _bootstrap() async {
    await _api.loadSavedSession();
    _activeBrandId = _api.activeBrandId;
    await _refreshAll();
  }

  Future<void> _refreshAll() async {
    try {
      final results = await Future.wait([
        _api.getMe(),
        _api.listBrands(),
        _api.getPlans().catchError((_) => <String, dynamic>{'plans': <dynamic>[]}),
        _api.listContentAngles().catchError((_) => <String, dynamic>{'options': <dynamic>[]}),
        _api.listReelStyles().catchError((_) => <String, dynamic>{'styles': <dynamic>[]}),
      ]);

      final me = results[0];
      final brandsRes = results[1];
      final plansRes = results[2];
      final anglesRes = results[3];
      final reelRes = results[4];

      final rawBrands = ((brandsRes['brands'] as List<dynamic>?) ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();

      String nextBrandId = _activeBrandId;
      if (!rawBrands.any((b) => b['id']?.toString() == nextBrandId) && rawBrands.isNotEmpty) {
        nextBrandId = rawBrands.first['id'].toString();
      }
      if (nextBrandId.isNotEmpty) {
        await _api.setActiveBrandId(nextBrandId);
      }

      final tplRes = await _api
          .listTemplates(nextBrandId)
          .catchError((_) => <String, dynamic>{'templates': <dynamic>[], 'categories': <dynamic>[]});

      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadError = '';
        _isGuest = me['isGuest'] == true;
        _user = me['user'] is Map ? Map<String, dynamic>.from(me['user'] as Map) : null;
        _plan = me['plan'] is Map ? Map<String, dynamic>.from(me['plan'] as Map) : null;
        _brands = rawBrands;
        _activeBrandId = nextBrandId;
        _plans = ((plansRes['plans'] as List<dynamic>?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        _contentAngles = ((anglesRes['options'] as List<dynamic>?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        final stylesList = ((reelRes['styles'] as List<dynamic>?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        if (stylesList.isNotEmpty) _reelStyles = stylesList;
        _templates = ((tplRes['templates'] as List<dynamic>?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        _templateCategories = ((tplRes['categories'] as List<dynamic>?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();

        final curTargets = (_activeBrand?['schedule']?['targets'] as List<dynamic>?)
            ?.map((e) => e.toString())
            .toList();
        if (curTargets != null && curTargets.isNotEmpty) {
          _selectedChannels = curTargets;
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadError = e.toString();
      });
    }
  }

  Future<void> _selectBrand(String brandId) async {
    await _api.setActiveBrandId(brandId);
    setState(() {
      _activeBrandId = brandId;
      _sharedCopyDraft = null;
      _sharedCopyDirty = false;
      _workingCalendarDay = null;
    });
    await _refreshAll();
  }

  void _enterWorkingCalendarDay(Map<String, dynamic> dayCtx) {
    final b = _activeBrand;
    final dk = (dayCtx['dateKey'] ?? '').toString();
    final existingPlans = (b?['calendarConfig']?['dayPlans'] as Map<String, dynamic>?) ?? {};
    final prevPlan = existingPlans[dk] is Map ? Map<String, dynamic>.from(existingPlans[dk] as Map) : null;
    setState(() {
      _workingDayPreSnapshot = {
        'brandId': _activeBrandId,
        'dateKey': dk,
        'dayOffset': (dayCtx['dayOffset'] is num) ? (dayCtx['dayOffset'] as num).round() : 0,
        'hadPrevPlan': prevPlan != null,
        'prevDayPlan': prevPlan,
      };
      _workingCalendarDay = Map<String, dynamic>.from(dayCtx);
    });
  }

  void _exitWorkingCalendarDay() {
    setState(() {
      _workingCalendarDay = null;
      _workingDayPreSnapshot = null;
    });
  }

  Future<void> _discardWorkingCalendarDay() async {
    final snap = _workingDayPreSnapshot;
    final dk = (_workingCalendarDay?['dateKey'] ?? '').toString();
    if (snap != null && dk.isNotEmpty && _activeBrandId == snap['brandId']) {
      try {
        if (snap['hadPrevPlan'] == true && snap['prevDayPlan'] is Map) {
          await _api.saveCalendarDayPlan(
            _activeBrandId,
            dateKey: dk,
            dayOffset: (snap['dayOffset'] as int?) ?? 0,
            dayPlan: Map<String, dynamic>.from(snap['prevDayPlan'] as Map),
          );
        } else {
          await _api.deleteCalendarDayPlan(_activeBrandId, dk);
        }
        await _refreshAll();
      } catch (_) {}
    }
    if (!mounted) return;
    setState(() {
      _workingCalendarDay = null;
      _workingDayPreSnapshot = null;
      _sharedCopyDraft = null;
      _sharedCopyDirty = false;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Cambios del día descartados.')),
    );
  }

  Future<void> _saveFinalWorkingCalendarDay() async {
    final day = _workingCalendarDay;
    final b = _activeBrand;
    if (day == null || b == null) return;
    final dateKey = (day['dateKey'] ?? '').toString();
    final dayOffset = (day['dayOffset'] is num) ? (day['dayOffset'] as num).round() : 0;
    final existingPlans = (b['calendarConfig']?['dayPlans'] as Map<String, dynamic>?) ?? {};
    final curPlan = existingPlans[dateKey] is Map
        ? Map<String, dynamic>.from(existingPlans[dateKey] as Map)
        : <String, dynamic>{};
    if (_sharedCopyDirty && _sharedCopyDraft != null) {
      curPlan['copyDraft'] = _sharedCopyDraft;
      if ((_sharedCopyDraft?['caption'] ?? '').toString().isNotEmpty) {
        curPlan['postDescription'] = _sharedCopyDraft!['caption'].toString();
      }
    }
    curPlan['finalizedAt'] = DateTime.now().toIso8601String();
    try {
      await _api.saveCalendarDayPlan(
        b['id'].toString(),
        dateKey: dateKey,
        dayOffset: dayOffset,
        dayPlan: curPlan,
      );
      await _refreshAll();
      if (!mounted) return;
      final lbl = (day['label'] ?? dateKey).toString();
      setState(() {
        _workingCalendarDay = null;
        _sharedCopyDraft = null;
        _sharedCopyDirty = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('✓ Configuración final guardada para $lbl. Volviste a Modo General.'),
          backgroundColor: TrimixColors.ok,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error al guardar el día: $e'), backgroundColor: TrimixColors.danger),
      );
    }
  }

  Widget _buildWorkingScopeBanner() {
    final day = _workingCalendarDay;
    // NO mostrar barra ni mensaje "Modo general" cuando se trabaja en general: solo al editar un día específico
    if (day == null || _tabIndex < 2 || _tabIndex > 4) return const SizedBox.shrink();
    final label = (day['label'] ?? day['dateKey'] ?? 'Fecha específica').toString();
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: BoxDecoration(
        color: TrimixColors.pink.withValues(alpha: 0.11),
        border: Border(
          bottom: BorderSide(color: TrimixColors.pink.withValues(alpha: 0.45)),
        ),
      ),
      child: Row(
        children: [
          const Icon(CupertinoIcons.calendar_today, size: 16, color: TrimixColors.pinkDeep),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'Editando: $label',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12.4, fontWeight: FontWeight.w700, color: TrimixColors.pinkDeep),
                ),
                const Text(
                  'Los cambios se guardarán solo en este día del calendario.',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 10.8, color: TrimixColors.muted),
                ),
              ],
            ),
          ),
          const SizedBox(width: 6),
          TextButton(
            style: TextButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              minimumSize: Size.zero,
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              foregroundColor: TrimixColors.ok,
            ),
            onPressed: _saveFinalWorkingCalendarDay,
            child: const Text('Guardar', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
          ),
          TextButton(
            style: TextButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
              minimumSize: Size.zero,
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              foregroundColor: TrimixColors.danger,
            ),
            onPressed: _discardWorkingCalendarDay,
            child: const Text('Descartar', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
          ),
        ],
      ),
    );
  }

  void _openAuthSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: TrimixColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => AuthAccountSheet(
        api: _api,
        user: _user,
        plan: _plan,
        isGuest: _isGuest,
        onAuthChanged: _refreshAll,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final activeB = _activeBrand;
    final hasOAuth = activeB?['credentials']?['facebook']?['oauthConnected'] == true ||
        activeB?['credentials']?['instagram']?['oauthConnected'] == true;
    final hasProducts = ((activeB?['products'] as List<dynamic>?) ?? []).isNotEmpty;

    final navTitle = const [
      'Conectar',
      'Negocio',
      'Tema',
      'Diseño y Reel',
      'Publicar',
      'Planes',
      'Chat Bot (Beta)',
      'Anuncios (Beta)',
    ][_tabIndex.clamp(0, 7)];

    return Stack(
      children: [
        Scaffold(
      key: _scaffoldKey,
      appBar: AppBar(
        centerTitle: false,
        titleSpacing: 4,
        leading: IconButton(
          tooltip: 'Menú',
          icon: const Icon(Icons.menu_rounded),
          onPressed: () => _scaffoldKey.currentState?.openDrawer(),
        ),
        title: Row(
          children: [
            const TrimixBrandEmblem(size: 34),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      const Text(
                        'Trimix',
                        style: TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w700,
                          letterSpacing: -0.3,
                          color: Color(0xFF18181B),
                        ),
                      ),
                      const Text(
                        ' · ',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w400,
                          color: TrimixColors.muted,
                        ),
                      ),
                      Flexible(
                        child: Text(
                          navTitle,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w500,
                            letterSpacing: -0.1,
                            color: TrimixColors.inkSoft,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                  if (activeB != null)
                    Text(
                      (activeB['name'] ?? 'Mi Página').toString(),
                      style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w500, color: TrimixColors.muted),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: GestureDetector(
              onTap: _openAuthSheet,
              child: CircleAvatar(
                radius: 17,
                backgroundColor: _isGuest ? TrimixColors.tint : TrimixColors.pink,
                backgroundImage: (!_isGuest && (_user?['picture'] ?? '').toString().isNotEmpty)
                    ? NetworkImage(_api.resolveUrl((_user?['picture'] ?? '').toString()))
                    : null,
                child: (_isGuest || (_user?['picture'] ?? '').toString().isEmpty)
                    ? Text(
                        _isGuest
                            ? '?'
                            : ((_user?['name'] ?? 'U').toString().isNotEmpty
                                    ? (_user?['name'] ?? 'U').toString()[0]
                                    : 'U')
                                .toUpperCase(),
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: _isGuest ? TrimixColors.ink : Colors.white,
                        ),
                      )
                    : null,
              ),
            ),
          ),
        ],
      ),

      // Menú lateral estilo 3 líneas (Facebook / iOS) con pasos ordenados y acceso a Planes
      drawer: Drawer(
        backgroundColor: TrimixColors.surface,
        child: SafeArea(
          child: Column(
            children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(18, 18, 18, 16),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Color(0xFFFFFFFF), Color(0xFFFCF6FA)],
                  ),
                ),
                child: const TrimixBrandLockup(emblemSize: 44),
              ),
              const Divider(height: 1, color: TrimixColors.border),
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  children: [
                    const Padding(
                      padding: EdgeInsets.fromLTRB(16, 8, 16, 4),
                      child: Text(
                        '1 · ESTUDIO DE DISEÑO',
                        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, letterSpacing: 1.0, color: TrimixColors.pinkDeep),
                      ),
                    ),
                    _drawerStepTile(0, '1', 'Conectar redes', hasOAuth),
                    _drawerStepTile(1, '2', 'Analizar negocio y PDFs', hasProducts),
                    _drawerStepTile(2, '3', 'Tema y calendario', hasProducts),
                    _drawerStepTile(3, '4', 'Plantillas y Video Reel', true),
                    _drawerStepTile(4, '5', 'Generar y publicar 3+1', false),
                    const Divider(height: 20, color: TrimixColors.border),
                    const Padding(
                      padding: EdgeInsets.fromLTRB(16, 2, 16, 4),
                      child: Text(
                        '2 · CHAT BOT IA',
                        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, letterSpacing: 1.0, color: TrimixColors.pinkDeep),
                      ),
                    ),
                    ListTile(
                      leading: const Icon(CupertinoIcons.chat_bubble_2_fill, color: TrimixColors.pink),
                      title: Row(
                        children: [
                          const Text('Chat Bot 24/7', style: TextStyle(fontWeight: FontWeight.w700)),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(colors: [TrimixColors.pink, TrimixColors.violet]),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Text(
                              'BETA',
                              style: TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w700),
                            ),
                          ),
                        ],
                      ),
                      subtitle: const Text('Inbox FB, IG, WhatsApp y comentarios', style: TextStyle(fontSize: 11.5)),
                      selected: _tabIndex == 6,
                      selectedTileColor: TrimixColors.pink.withValues(alpha: 0.08),
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _tabIndex = 6);
                      },
                    ),
                    const Divider(height: 16, color: TrimixColors.border),
                    const Padding(
                      padding: EdgeInsets.fromLTRB(16, 2, 16, 4),
                      child: Text(
                        '3 · ANUNCIOS META',
                        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, letterSpacing: 1.0, color: TrimixColors.violet),
                      ),
                    ),
                    ListTile(
                      leading: const Icon(CupertinoIcons.speaker_2_fill, color: TrimixColors.violet),
                      title: Row(
                        children: [
                          const Text('Gestor de Anuncios', style: TextStyle(fontWeight: FontWeight.w700)),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(colors: [TrimixColors.pink, TrimixColors.violet]),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Text(
                              'BETA',
                              style: TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w700),
                            ),
                          ),
                        ],
                      ),
                      subtitle: const Text('Campañas activas, edición, pausa y creación', style: TextStyle(fontSize: 11.5)),
                      selected: _tabIndex == 7,
                      selectedTileColor: TrimixColors.pink.withValues(alpha: 0.08),
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _tabIndex = 7);
                      },
                    ),
                    const Divider(height: 16, color: TrimixColors.border),
                    ListTile(
                      leading: const Icon(CupertinoIcons.sparkles, color: TrimixColors.pink),
                      title: const Text('Planes', style: TextStyle(fontWeight: FontWeight.w500)),
                      selected: _tabIndex == 5,
                      onTap: () {
                        Navigator.pop(context);
                        setState(() => _tabIndex = 5);
                      },
                    ),
                    ListTile(
                      leading: const Icon(CupertinoIcons.person_crop_circle),
                      title: Text(
                        _isGuest ? 'Iniciar sesión' : (_user?['name'] ?? 'Mi cuenta').toString(),
                        style: const TextStyle(fontWeight: FontWeight.w500),
                      ),
                      subtitle: Text(
                        _isGuest ? 'Google, Apple o correo' : (_user?['email'] ?? '').toString(),
                        style: const TextStyle(fontSize: 11.5),
                      ),
                      onTap: () {
                        Navigator.pop(context);
                        _openAuthSheet();
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),

      body: _loading
          ? const Center(
              child: TrimixPulseLoader(
                label: 'Preparando tu estudio Trimix...',
                size: 62,
              ),
            )
          : _loadError.isNotEmpty && _brands.isEmpty
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const TrimixBrandEmblem(size: 68),
                        const SizedBox(height: 16),
                        const Text('Sin conexión con Trimix', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 17)),
                        const SizedBox(height: 6),
                        Text(_loadError, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12.5, color: TrimixColors.muted)),
                        const SizedBox(height: 16),
                        TrimixGradientButton(label: 'Reintentar', onPressed: _refreshAll, fullWidth: false),
                      ],
                    ),
                  ),
                )
              : Column(
                  children: [
                    _buildWorkingScopeBanner(),
                    Expanded(
                      child: IndexedStack(
                        index: _tabIndex.clamp(0, 7),
                        children: [
                          StepConnectView(
                            api: _api,
                            brands: _brands,
                            activeBrand: activeB,
                            selectedChannels: _selectedChannels,
                            onSelectBrand: _selectBrand,
                            onChannelsChanged: (ch) => setState(() => _selectedChannels = ch),
                            onRefresh: _refreshAll,
                            onNext: () => setState(() => _tabIndex = 1),
                          ),
                          StepBusinessView(
                            api: _api,
                            activeBrand: activeB,
                            onRefresh: _refreshAll,
                            onBack: () => setState(() => _tabIndex = 0),
                            onNext: () => setState(() => _tabIndex = 2),
                          ),
                          StepTopicsView(
                            api: _api,
                            activeBrand: activeB,
                            contentAngles: _contentAngles,
                            templates: _templates,
                            workingCalendarDay: _workingCalendarDay,
                            onEnterWorkingDay: _enterWorkingCalendarDay,
                            onExitWorkingDay: _exitWorkingCalendarDay,
                            onRefresh: _refreshAll,
                            onBack: () => setState(() => _tabIndex = 1),
                            onNext: () => setState(() => _tabIndex = 3),
                          ),
                          StepStyleView(
                            api: _api,
                            activeBrand: activeB,
                            templates: _templates,
                            templateCategories: _templateCategories,
                            reelStyles: _reelStyles,
                            sharedCopyDraft: _sharedCopyDraft,
                            sharedCopyDirty: _sharedCopyDirty,
                            workingCalendarDay: _workingCalendarDay,
                            onCopyDraftChanged: (draft, dirty) => setState(() {
                              _sharedCopyDraft = draft;
                              _sharedCopyDirty = dirty;
                            }),
                            onRefresh: _refreshAll,
                            onBack: () => setState(() => _tabIndex = 2),
                            onNext: () => setState(() => _tabIndex = 4),
                          ),
                          StepPublishView(
                            api: _api,
                            activeBrand: activeB,
                            selectedChannels: _selectedChannels,
                            activeTemplateName: _activeTemplateName,
                            activeReelStyleName: _activeReelStyleName,
                            sharedCopyDraft: _sharedCopyDraft,
                            sharedCopyDirty: _sharedCopyDirty,
                            workingCalendarDay: _workingCalendarDay,
                            onSaveFinalWorkingDay: _saveFinalWorkingCalendarDay,
                            onExitWorkingDay: _discardWorkingCalendarDay,
                            onCopyDraftChanged: (draft, dirty) => setState(() {
                              _sharedCopyDraft = draft;
                              _sharedCopyDirty = dirty;
                            }),
                            onRefresh: _refreshAll,
                            onBack: () => setState(() => _tabIndex = 3),
                            onOpenPlans: () => setState(() => _tabIndex = 5),
                          ),
                          PlansView(
                            api: _api,
                            plans: _plans,
                            currentPlan: _plan,
                            isGuest: _isGuest,
                            onRequireAuth: _openAuthSheet,
                          ),
                          ChatbotView(
                            api: _api,
                            brands: _brands,
                            activeBrand: activeB,
                            onSelectBrand: _selectBrand,
                            onRefresh: _refreshAll,
                          ),
                          AdsView(
                            api: _api,
                            activeBrand: activeB,
                            onRefresh: _refreshAll,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),

      // Barra de navegación inferior 100% nativa, compacta y pegada al borde inferior (iPhone & Android)
      bottomNavigationBar: _TrimixCompactBottomBar(
        selectedIndex: _tabIndex < 5 ? _tabIndex : 0,
        onSelect: (idx) => setState(() => _tabIndex = idx),
      ),
    ),
        if (_showSplash)
          Positioned.fill(
            child: TrimixLaunchSplash(
              onFinished: () {
                if (mounted) setState(() => _showSplash = false);
              },
            ),
          ),
      ],
    );
  }

  Widget _drawerStepTile(int idx, String num, String title, bool done) {
    final isSel = _tabIndex == idx;
    return ListTile(
      selected: isSel,
      selectedTileColor: TrimixColors.pink.withValues(alpha: 0.08),
      leading: CircleAvatar(
        radius: 13,
        backgroundColor: isSel
            ? TrimixColors.pink
            : done
                ? TrimixColors.ok
                : TrimixColors.tint,
        child: Text(
          done ? '✓' : num,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: (isSel || done) ? Colors.white : TrimixColors.ink,
          ),
        ),
      ),
      title: Text(
        title,
        style: TextStyle(
          fontSize: 14,
          fontWeight: isSel ? FontWeight.w600 : FontWeight.w600,
          color: isSel ? TrimixColors.pinkDeep : TrimixColors.ink,
        ),
      ),
      onTap: () {
        Navigator.pop(context);
        setState(() => _tabIndex = idx);
      },
    );
  }
}

class _TrimixCompactBottomBar extends StatelessWidget {
  final int selectedIndex;
  final ValueChanged<int> onSelect;

  const _TrimixCompactBottomBar({
    required this.selectedIndex,
    required this.onSelect,
  });

  static const List<({IconData icon, IconData activeIcon, String label})> _items = [
    (icon: CupertinoIcons.link, activeIcon: CupertinoIcons.link, label: 'Conectar'),
    (icon: CupertinoIcons.doc_text_search, activeIcon: CupertinoIcons.doc_text_search, label: 'Negocio'),
    (icon: CupertinoIcons.calendar, activeIcon: CupertinoIcons.calendar, label: 'Tema'),
    (icon: CupertinoIcons.square_grid_2x2, activeIcon: CupertinoIcons.square_grid_2x2_fill, label: 'Diseño'),
    (icon: CupertinoIcons.paperplane, activeIcon: CupertinoIcons.paperplane_fill, label: 'Publicar'),
  ];

  @override
  Widget build(BuildContext context) {
    final sysBottom = MediaQuery.paddingOf(context).bottom;
    // Elevada un ~30% respecto al borde inferior para mayor comodidad táctil, manteniéndose abajo
    final compactBottom = sysBottom > 0 ? (sysBottom * 0.72).clamp(12.0, 24.0) : 10.0;

    return Container(
      decoration: const BoxDecoration(
        color: TrimixColors.surface,
        border: Border(top: BorderSide(color: TrimixColors.border, width: 0.8)),
      ),
      padding: EdgeInsets.only(top: 7, bottom: compactBottom, left: 6, right: 6),
      child: SizedBox(
        height: 62,
        child: Row(
          children: List.generate(_items.length, (i) {
            final item = _items[i];
            final active = selectedIndex == i;
            return Expanded(
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: () => onSelect(i),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
                      decoration: BoxDecoration(
                        color: active ? TrimixColors.pink.withValues(alpha: 0.14) : Colors.transparent,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Icon(
                        active ? item.activeIcon : item.icon,
                        size: 21,
                        color: active ? TrimixColors.pinkDeep : TrimixColors.muted,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      item.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 11.5,
                        height: 1.12,
                        fontWeight: active ? FontWeight.w600 : FontWeight.w500,
                        color: active ? TrimixColors.pinkDeep : TrimixColors.muted,
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
        ),
      ),
    );
  }
}
