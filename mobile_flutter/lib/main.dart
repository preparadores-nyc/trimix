import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'screens/auth_sheet.dart';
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
  String _loadError = '';

  bool _isGuest = true;
  Map<String, dynamic>? _user;
  Map<String, dynamic>? _plan;
  List<Map<String, dynamic>> _plans = [];
  List<Map<String, dynamic>> _brands = [];
  String _activeBrandId = '';
  List<String> _selectedChannels = ['instagram', 'facebook'];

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
    setState(() => _activeBrandId = brandId);
    await _refreshAll();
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
      'Temas',
      'Diseño y Reel',
      'Publicar',
      'Planes',
    ][_tabIndex.clamp(0, 5)];

    return Scaffold(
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
                    _drawerStepTile(0, '1', 'Conectar redes', hasOAuth),
                    _drawerStepTile(1, '2', 'Analizar negocio y PDFs', hasProducts),
                    _drawerStepTile(2, '3', 'Temas y calendario', hasProducts),
                    _drawerStepTile(3, '4', 'Plantillas y Video Reel', true),
                    _drawerStepTile(4, '5', 'Generar y publicar 3+1', false),
                    const Divider(height: 20, color: TrimixColors.border),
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
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TrimixBrandEmblem(size: 64),
                  SizedBox(height: 18),
                  SizedBox(
                    width: 24,
                    height: 24,
                    child: CircularProgressIndicator(strokeWidth: 2.4, color: TrimixColors.pink),
                  ),
                  SizedBox(height: 12),
                  Text('Cargando tu estudio Trimix...', style: TextStyle(color: TrimixColors.muted)),
                ],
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
              : IndexedStack(
                  index: _tabIndex.clamp(0, 5),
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
                  ],
                ),

      // Barra de navegación inferior 100% nativa (iPhone & Android)
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex < 5 ? _tabIndex : 0,
        backgroundColor: TrimixColors.surface,
        indicatorColor: TrimixColors.pink.withValues(alpha: 0.14),
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        destinations: const [
          NavigationDestination(
            icon: Icon(CupertinoIcons.link),
            selectedIcon: Icon(CupertinoIcons.link, color: TrimixColors.pinkDeep),
            label: 'Conectar',
          ),
          NavigationDestination(
            icon: Icon(CupertinoIcons.doc_text_search),
            selectedIcon: Icon(CupertinoIcons.doc_text_search, color: TrimixColors.pinkDeep),
            label: 'Negocio',
          ),
          NavigationDestination(
            icon: Icon(CupertinoIcons.calendar),
            selectedIcon: Icon(CupertinoIcons.calendar, color: TrimixColors.pinkDeep),
            label: 'Temas',
          ),
          NavigationDestination(
            icon: Icon(CupertinoIcons.square_grid_2x2),
            selectedIcon: Icon(CupertinoIcons.square_grid_2x2_fill, color: TrimixColors.pinkDeep),
            label: 'Diseño',
          ),
          NavigationDestination(
            icon: Icon(CupertinoIcons.paperplane),
            selectedIcon: Icon(CupertinoIcons.paperplane_fill, color: TrimixColors.pinkDeep),
            label: 'Publicar',
          ),
        ],
      ),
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
