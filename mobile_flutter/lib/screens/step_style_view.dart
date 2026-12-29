import 'dart:async';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class StepStyleView extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? activeBrand;
  final List<Map<String, dynamic>> templates;
  final List<Map<String, dynamic>> templateCategories;
  final List<Map<String, dynamic>> reelStyles;
  final Future<void> Function() onRefresh;
  final VoidCallback onBack;
  final VoidCallback onNext;

  const StepStyleView({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.templates,
    required this.templateCategories,
    required this.reelStyles,
    required this.onRefresh,
    required this.onBack,
    required this.onNext,
  });

  @override
  State<StepStyleView> createState() => _StepStyleViewState();
}

class _StepStyleViewState extends State<StepStyleView> {
  static const List<Map<String, String>> _allTextSlotsFallback = [
    {'id': 'brand', 'label': 'Nombre de marca / Encabezado'},
    {'id': 'tag', 'label': 'Etiqueta / Categoría superior'},
    {'id': 'title', 'label': 'Titular principal'},
    {'id': 'accent', 'label': 'Subtítulo / Destacado'},
    {'id': 'price', 'label': 'Precio / Chip de oferta'},
    {'id': 'detail', 'label': 'Descripción / Texto principal'},
    {'id': 'points', 'label': 'Puntos destacados / Pasos'},
    {'id': 'bubble', 'label': 'Mensajes / Comparativa / Tarjetas'},
    {'id': 'cta', 'label': 'Botón de acción (CTA)'},
    {'id': 'footer', 'label': 'Pie / Sitio web / Contacto'},
  ];

  final _reelPromptCtrl = TextEditingController();
  final _customTplNameCtrl = TextEditingController();

  String _activeCat = 'all';
  bool _tplRotEnabled = false;
  List<String> _tplRotIds = [];
  String _logoVariant = 'auto';
  double _logoScale = 1.0;
  double _fontScale = 1.0;
  Map<String, double> _textSizes = {
    'brand': 1.0,
    'tag': 1.0,
    'title': 1.0,
    'accent': 1.0,
    'price': 1.0,
    'detail': 1.0,
    'points': 1.0,
    'bubble': 1.0,
    'cta': 1.0,
    'footer': 1.0,
  };
  String _colorVarMode = 'original';
  String _colorVarFreq = 'per_piece';
  String _colorVarFill = 'gradient';
  bool _colorApplyReel = true;
  String _prodImgSize = 'medium';
  String _prodImgPos = 'auto';
  String _prodImgFrame = 'card_glass';

  String _reelStyle = 'flyer_sync';
  bool _reelRotEnabled = false;
  List<String> _reelRotStyles = [];
  int _reelDuration = 12;
  String _reelPace = 'balanced';
  String _reelAudio = 'upbeat_pop';
  bool _reelCaptions = true;
  String _reelColorMode = 'original';
  String _reelColorFreq = 'per_piece';
  String _reelColorFill = 'gradient';

  // Vista previa en tiempo real dentro de la pestaña de Diseño
  String _liveFormat = 'story';
  int _liveSeedSalt = 0;
  int _livePreviewRev = 1;
  String _livePreviewUrl = '';
  bool _livePreviewLoading = false;
  Timer? _livePreviewDebounce;

  bool _busy = false;
  String _msg = '';
  String _loadedBrandId = '';
  Timer? _tplWaitTimer;

  @override
  void initState() {
    super.initState();
    _sync(widget.activeBrand);
  }

  @override
  void didUpdateWidget(covariant StepStyleView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.activeBrand?['id'] != _loadedBrandId) {
      _sync(widget.activeBrand);
    } else if (_livePreviewUrl.isEmpty && widget.activeBrand != null) {
      _scheduleLivePreviewUpdate(immediate: true);
    }
  }

  void _sync(Map<String, dynamic>? b) {
    if (b == null) return;
    _loadedBrandId = (b['id'] ?? '').toString();
    _activeCat = 'all';
    _msg = '';
    _customTplNameCtrl.clear();
    final trot = (b['templateRotation'] as Map<String, dynamic>?) ?? {};
    _tplRotEnabled = trot['enabled'] == true;
    _tplRotIds = ((trot['templateIds'] as List<dynamic>?) ?? []).map((e) => e.toString()).toList();
    final fsc = (b['flyerStyleConfig'] as Map<String, dynamic>?) ?? {};
    _logoVariant = (fsc['logoVariant'] ?? 'auto').toString();
    _logoScale = ((fsc['logoScale'] is num) ? (fsc['logoScale'] as num).toDouble() : 1.0).clamp(0.6, 1.8);
    _fontScale = ((fsc['fontScale'] is num) ? (fsc['fontScale'] as num).toDouble() : 1.0).clamp(0.65, 1.65);
    final ts = (fsc['textSizes'] as Map<String, dynamic>?) ?? {};
    double parseTs(dynamic raw) => ((raw is num) ? raw.toDouble() : 1.0).clamp(0.55, 1.85);
    _textSizes = {
      'brand': parseTs(ts['brand']),
      'tag': parseTs(ts['tag']),
      'title': parseTs(ts['title']),
      'accent': parseTs(ts['accent']),
      'price': parseTs(ts['price']),
      'detail': parseTs(ts['detail']),
      'points': parseTs(ts['points']),
      'bubble': parseTs(ts['bubble']),
      'cta': parseTs(ts['cta']),
      'footer': parseTs(ts['footer']),
    };
    final cv = (fsc['colorVariation'] as Map<String, dynamic>?) ?? {};
    _colorVarMode = (cv['mode'] == 'random') ? 'random' : 'original';
    _colorVarFreq = (cv['frequency'] == 'daily') ? 'daily' : 'per_piece';
    _colorVarFill = (cv['fillMode'] == 'solid') ? 'solid' : 'gradient';
    _colorApplyReel = cv['applyToReel'] != false;
    final pic = (fsc['productImageConfig'] as Map<String, dynamic>?) ?? {};
    _prodImgSize = const ['compact', 'medium', 'large', 'hero'].contains((pic['size'] ?? '').toString()) ? pic['size'].toString() : 'medium';
    _prodImgPos = const ['auto', 'top_center', 'center_float', 'right_showcase', 'left_showcase', 'bottom_feature'].contains((pic['position'] ?? '').toString()) ? pic['position'].toString() : 'auto';
    _prodImgFrame = const ['card_glass', 'polaroid', 'clean_cutout', 'circle_badge'].contains((pic['frame'] ?? '').toString()) ? pic['frame'].toString() : 'card_glass';

    final rc = (b['reelConfig'] as Map<String, dynamic>?) ?? {};
    _reelStyle = (rc['style'] ?? 'flyer_sync').toString();
    final rrot = (rc['rotation'] as Map<String, dynamic>?) ?? {};
    _reelRotEnabled = rrot['enabled'] == true;
    _reelRotStyles = ((rrot['styles'] as List<dynamic>?) ?? []).map((e) => e.toString()).toList();
    final rawDur = (rc['durationSec'] is num) ? (rc['durationSec'] as num).round() : 12;
    _reelDuration = const [8, 10, 12, 15, 20, 30].contains(rawDur) ? rawDur : 12;
    _reelPace = (rc['pace'] ?? 'balanced').toString();
    final rawAudio = (rc['audioMode'] ?? 'upbeat_pop').toString();
    _reelAudio = rawAudio == 'music_sfx'
        ? 'upbeat_pop'
        : (rawAudio == 'music_soft' ? 'lofi_chill' : rawAudio);
    _reelCaptions = rc['showCaptions'] != false;
    _reelPromptCtrl.text = (rc['prompt'] ?? '').toString();
    final rcv = (rc['colorVariation'] as Map<String, dynamic>?) ?? {};
    _reelColorMode = (rcv['mode'] == 'random') ? 'random' : 'original';
    _reelColorFreq = (rcv['frequency'] == 'daily') ? 'daily' : 'per_piece';
    _reelColorFill = (rcv['fillMode'] == 'solid') ? 'solid' : 'gradient';

    _scheduleLivePreviewUpdate(immediate: true);
  }

  @override
  void dispose() {
    _tplWaitTimer?.cancel();
    _livePreviewDebounce?.cancel();
    _reelPromptCtrl.dispose();
    _customTplNameCtrl.dispose();
    super.dispose();
  }

  String get _activeTplId {
    final raw = (widget.activeBrand?['storyTemplateId'] ?? 'glass-pink').toString();
    return (raw.isEmpty || raw == 'ai-auto') ? 'glass-pink' : raw;
  }

  Map<String, dynamic>? get _activeTemplateObj {
    final tid = _activeTplId;
    for (final t in widget.templates) {
      if (t['id']?.toString() == tid) return t;
    }
    return widget.templates.isNotEmpty ? widget.templates.first : null;
  }

  List<Map<String, String>> get _activeTemplateTextSlots {
    final rawSlots = _activeTemplateObj?['textSlots'];
    if (rawSlots is List && rawSlots.isNotEmpty) {
      final parsed = <Map<String, String>>[];
      for (final item in rawSlots) {
        if (item is Map && item['id'] != null) {
          parsed.add({
            'id': item['id'].toString(),
            'label': (item['label'] ?? item['id']).toString(),
          });
        }
      }
      if (parsed.isNotEmpty) return parsed;
    }
    return _allTextSlotsFallback;
  }

  void _scheduleLivePreviewUpdate({bool immediate = false, String? overrideTplId}) {
    _livePreviewDebounce?.cancel();
    final b = widget.activeBrand;
    if (b == null || widget.templates.isEmpty) return;
    void fire() {
      if (!mounted) return;
      final tplId = overrideTplId ?? _activeTplId;
      final roundedSizes = <String, double>{};
      _textSizes.forEach((k, v) {
        roundedSizes[k] = double.parse(v.toStringAsFixed(2));
      });
      _livePreviewRev += 1;
      final nextUrl = widget.api.buildLivePreviewImageUrl(
        templateId: tplId,
        brandId: (b['id'] ?? '').toString(),
        format: _liveFormat,
        logoVariant: _logoVariant,
        logoScale: _logoScale,
        fontScale: _fontScale,
        textSizes: roundedSizes,
        colorMode: _colorVarMode,
        colorFreq: _colorVarFreq,
        colorFill: _colorVarFill,
        seedSalt: _liveSeedSalt,
        prodImgSize: _prodImgSize,
        prodImgPos: _prodImgPos,
        prodImgFrame: _prodImgFrame,
        revision: _livePreviewRev,
      );
      setState(() {
        _livePreviewUrl = nextUrl;
        _livePreviewLoading = true;
      });
    }

    if (immediate) {
      fire();
    } else {
      _livePreviewDebounce = Timer(const Duration(milliseconds: 280), fire);
    }
  }

  Future<void> _saveFlyerStyleConfig({bool refreshPreview = true}) async {
    final b = widget.activeBrand;
    if (b == null) return;
    if (refreshPreview) _scheduleLivePreviewUpdate();
    final roundedSizes = <String, double>{};
    _textSizes.forEach((k, v) {
      roundedSizes[k] = double.parse(v.toStringAsFixed(2));
    });
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'flyerStyleConfig': {
          'logoVariant': _logoVariant,
          'logoScale': double.parse(_logoScale.toStringAsFixed(2)),
          'fontScale': double.parse(_fontScale.toStringAsFixed(2)),
          'textSizes': roundedSizes,
          'colorVariation': {
            'mode': _colorVarMode,
            'frequency': _colorVarFreq,
            'fillMode': _colorVarFill,
            'applyToReel': _colorApplyReel,
          },
          'productImageConfig': {
            'size': _prodImgSize,
            'position': _prodImgPos,
            'frame': _prodImgFrame,
          },
        },
      });
      await widget.onRefresh();
    } catch (_) {}
  }

  Future<void> _renameCustomTemplate(String id, String currentName) async {
    final ctrl = TextEditingController(text: currentName);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Renombrar plantilla'),
        content: TextField(
          controller: ctrl,
          decoration: const InputDecoration(labelText: 'Nuevo nombre'),
          autofocus: true,
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
        ],
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return;
    setState(() => _busy = true);
    try {
      await widget.api.renameCustomTemplate(id, ctrl.text.trim());
      await widget.onRefresh();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _deleteCustomTemplate(String id) async {
    setState(() => _busy = true);
    try {
      await widget.api.deleteCustomTemplate(id);
      await widget.onRefresh();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _selectTemplate(String tplId) async {
    final b = widget.activeBrand;
    if (b == null) return;
    if (_tplRotEnabled) {
      final next = List<String>.from(_tplRotIds);
      if (next.contains(tplId)) {
        next.remove(tplId);
      } else {
        next.add(tplId);
      }
      await _saveTemplateRotation(true, next);
      return;
    }
    setState(() => _busy = true);
    _scheduleLivePreviewUpdate(immediate: true, overrideTplId: tplId);
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'storyTemplateId': tplId,
        'feedTemplateId': tplId,
      });
      await widget.onRefresh();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveTemplateRotation(bool enabled, List<String> ids) async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _tplRotEnabled = enabled;
      _tplRotIds = ids;
      _busy = true;
    });
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'templateRotation': {
          'enabled': enabled,
          'templateIds': ids,
        },
      });
      await widget.onRefresh();
      setState(() {
        _msg = enabled
            ? 'Flyer Rotativo activo (${ids.isEmpty ? widget.templates.length : ids.length} plantillas) para esta página.'
            : 'Flyer Rotativo desactivado.';
      });
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _uploadCustomTemplate() async {
    final b = widget.activeBrand;
    if (b == null) return;
    final res = await FilePicker.platform.pickFiles(type: FileType.image, withData: true);
    if (res == null || res.files.isEmpty || res.files.first.bytes == null) return;
    int remSec = 18;
    setState(() {
      _busy = true;
      _msg = 'Analizando tu diseño y convirtiéndolo 1-a-1... espera aprox. ${remSec}s';
    });
    _tplWaitTimer?.cancel();
    _tplWaitTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      remSec = remSec > 2 ? remSec - 1 : 2;
      setState(() => _msg = 'Analizando tu diseño y convirtiéndolo 1-a-1... espera aprox. ${remSec}s');
    });
    try {
      final f = res.files.first;
      final name = _customTplNameCtrl.text.trim().isNotEmpty
          ? _customTplNameCtrl.text.trim()
          : f.name.replaceAll(RegExp(r'\.[^.]+$'), '');
      final out = await widget.api.uploadCustomTemplate(
        brandId: b['id'].toString(),
        name: name,
        bytes: f.bytes!,
        fileName: f.name,
      );
      final newId = out['template']?['id']?.toString();
      if (newId != null) {
        await widget.api.saveBrand({
          'id': b['id'],
          'storyTemplateId': newId,
          'feedTemplateId': newId,
        });
      }
      _customTplNameCtrl.clear();
      setState(() {
        _activeCat = 'mis-templates';
        _msg = '"$name" convertido 1-a-1 y guardado en Mis Plantillas.';
      });
      await widget.onRefresh();
      _scheduleLivePreviewUpdate(immediate: true, overrideTplId: newId);
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      _tplWaitTimer?.cancel();
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveReelConfig([String? overrideStyle, bool? overrideRotEnabled, List<String>? overrideRotStyles]) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final styleToSave = overrideStyle ?? _reelStyle;
    final rotEnabled = overrideRotEnabled ?? _reelRotEnabled;
    final rotStyles = overrideRotStyles ?? _reelRotStyles;
    setState(() {
      _reelStyle = styleToSave;
      _reelRotEnabled = rotEnabled;
      _reelRotStyles = rotStyles;
      _busy = true;
    });
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'reelConfig': {
          'style': styleToSave,
          'prompt': _reelPromptCtrl.text.trim(),
          'durationSec': _reelDuration,
          'pace': _reelPace,
          'audioMode': _reelAudio,
          'showCaptions': _reelCaptions,
          'rotation': {
            'enabled': rotEnabled,
            'styles': rotStyles,
          },
          'colorVariation': {
            'mode': _reelColorMode,
            'frequency': _reelColorFreq,
            'fillMode': _reelColorFill,
            'applyToReel': true,
          },
        },
      });
      await widget.onRefresh();
      setState(() {
        _msg = rotEnabled
            ? 'Reel Rotativo guardado (${rotStyles.isEmpty ? widget.reelStyles.length : rotStyles.length} estilos · ${_reelDuration}s) para esta página.'
            : 'Estilo y paleta de Video Reel guardados para esta página.';
      });
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _openFullLivePreview() {
    if (_livePreviewUrl.isEmpty) return;
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black,
        insetPadding: const EdgeInsets.all(14),
        child: Stack(
          children: [
            InteractiveViewer(
              minScale: 1.0,
              maxScale: 3.5,
              child: Center(
                child: Image.network(_livePreviewUrl, fit: BoxFit.contain),
              ),
            ),
            Positioned(
              top: 8,
              right: 8,
              child: IconButton.filled(
                style: IconButton.styleFrom(backgroundColor: Colors.black54, foregroundColor: Colors.white),
                onPressed: () => Navigator.pop(ctx),
                icon: const Icon(Icons.close_rounded),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildLivePreviewCard() {
    final tplName = (_activeTemplateObj?['name'] ?? _activeTplId).toString();
    final isStory = _liveFormat == 'story';
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: TrimixColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: TrimixColors.pink.withValues(alpha: 0.25)),
        boxShadow: [
          BoxShadow(
            color: TrimixColors.pink.withValues(alpha: 0.08),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: const BoxDecoration(
                  color: TrimixColors.pink,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 7),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'VISTA PREVIA EN TIEMPO REAL',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.6,
                        color: TrimixColors.pinkDeep,
                      ),
                    ),
                    Text(
                      tplName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                    ),
                  ],
                ),
              ),
              SegmentedButton<String>(
                showSelectedIcon: false,
                style: SegmentedButton.styleFrom(
                  visualDensity: VisualDensity.compact,
                  textStyle: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600),
                ),
                segments: const [
                  ButtonSegment(value: 'story', label: Text('9:16')),
                  ButtonSegment(value: 'feed', label: Text('1:1')),
                ],
                selected: {_liveFormat},
                onSelectionChanged: (s) {
                  setState(() => _liveFormat = s.first);
                  _scheduleLivePreviewUpdate(immediate: true);
                },
              ),
            ],
          ),
          const SizedBox(height: 12),
          Center(
            child: GestureDetector(
              onTap: _openFullLivePreview,
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 240),
                curve: Curves.easeOutCubic,
                width: isStory ? 226 : 264,
                height: isStory ? 402 : 264,
                decoration: BoxDecoration(
                  color: const Color(0xFF0F172A),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: TrimixColors.border),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.14),
                      blurRadius: 16,
                      offset: const Offset(0, 8),
                    ),
                  ],
                ),
                clipBehavior: Clip.antiAlias,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (_livePreviewUrl.isNotEmpty)
                      Image.network(
                        _livePreviewUrl,
                        fit: BoxFit.cover,
                        gaplessPlayback: true,
                        frameBuilder: (_, child, frame, wasSync) {
                          if (frame != null && _livePreviewLoading) {
                            WidgetsBinding.instance.addPostFrameCallback((_) {
                              if (mounted && _livePreviewLoading) {
                                setState(() => _livePreviewLoading = false);
                              }
                            });
                          }
                          return child;
                        },
                        errorBuilder: (_, __, ___) {
                          if (_livePreviewLoading) {
                            WidgetsBinding.instance.addPostFrameCallback((_) {
                              if (mounted && _livePreviewLoading) {
                                setState(() => _livePreviewLoading = false);
                              }
                            });
                          }
                          return Container(
                            color: const Color(0xFF141626),
                            alignment: Alignment.center,
                            child: const Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                TrimixBrandEmblem(size: 46),
                                SizedBox(height: 8),
                                Text(
                                  'Vista previa en vivo',
                                  style: TextStyle(color: Colors.white70, fontSize: 12),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    if (_livePreviewLoading)
                      Container(
                        color: Colors.black.withValues(alpha: 0.36),
                        alignment: Alignment.center,
                        child: const TrimixPulseLoader(label: '', size: 42),
                      ),
                    Positioned(
                      bottom: 8,
                      right: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.68),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(CupertinoIcons.zoom_in, size: 12, color: Colors.white),
                            SizedBox(width: 4),
                            Text('Ampliar', style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w500)),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              if (_colorVarMode == 'random')
                FilledButton.tonalIcon(
                  onPressed: () {
                    setState(() => _liveSeedSalt += 1);
                    _scheduleLivePreviewUpdate(immediate: true);
                  },
                  icon: const Icon(CupertinoIcons.sparkles, size: 15),
                  label: const Text('Otra paleta', style: TextStyle(fontSize: 12)),
                )
              else
                const Expanded(
                  child: Text(
                    'Despliega abajo cualquier opción para ver cambios al instante.',
                    style: TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                  ),
                ),
              const Spacer(),
              TextButton.icon(
                onPressed: () {
                  final b = widget.activeBrand;
                  final url = widget.api.buildTemplatePreviewUrl(_activeTplId, (b?['id'] ?? '').toString(), format: _liveFormat);
                  launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
                },
                icon: const Icon(CupertinoIcons.arrow_up_right_square, size: 14),
                label: const Text('Web', style: TextStyle(fontSize: 12)),
              ),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final activeTplId = _activeTplId;
    final filtered = _activeCat == 'all'
        ? widget.templates
        : widget.templates.where((t) => t['category'] == _activeCat).toList();
    final tabs = [
      {'id': 'all', 'name': 'Todas', 'count': widget.templates.length},
      ...widget.templateCategories,
    ];
    final slots = _activeTemplateTextSlots;
    final flyerFillLabel = _colorVarFill == 'solid' ? 'Color fijo' : 'Degradado';
    final flyerColorBadge = _colorVarMode == 'random'
        ? '48 paletas (${_colorVarFreq == 'daily' ? '1/día' : 'c/pieza'}) · $flyerFillLabel'
        : 'Original · $flyerFillLabel';
    final reelFillLabel = _reelColorFill == 'solid' ? 'Color fijo' : 'Degradado';
    final reelColorBadge = _reelColorMode == 'random'
        ? '48 paletas (${_reelColorFreq == 'daily' ? '1/día' : 'c/Reel'}) · $reelFillLabel'
        : 'Original · $reelFillLabel';

    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 36),
      children: [
        const TrimixSectionHeader(
          kicker: 'Paso 4 de 5',
          title: 'Diseña tu flyer y Video Reel',
          subtitle: 'Elige tu plantilla y mira los ajustes en vivo. Las opciones avanzadas permanecen minimizadas hasta que quieras abrirlas.',
        ),

        // Categorías horizontales
        SizedBox(
          height: 38,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: tabs.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (_, idx) {
              final tab = tabs[idx];
              final id = tab['id'].toString();
              final sel = _activeCat == id;
              return ChoiceChip(
                selected: sel,
                showCheckmark: false,
                selectedColor: TrimixColors.pink,
                backgroundColor: TrimixColors.tint,
                label: Text(
                  '${tab['name']} (${tab['count'] ?? 0})',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w500,
                    color: sel ? Colors.white : TrimixColors.inkSoft,
                  ),
                ),
                onSelected: (_) => setState(() => _activeCat = id),
              );
            },
          ),
        ),
        const SizedBox(height: 14),

        // Carrusel horizontal de plantillas
        if (filtered.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 20),
            child: Text(
              'Aún no tienes plantillas en esta categoría. Despliega "Subir a Mis Plantillas" abajo.',
              style: TextStyle(fontSize: 13, color: TrimixColors.muted),
            ),
          )
        else
          SizedBox(
            height: 300,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              itemCount: filtered.length,
              separatorBuilder: (_, __) => const SizedBox(width: 12),
              itemBuilder: (_, idx) {
                final t = filtered[idx];
                final id = t['id'].toString();
                final isSel = !_tplRotEnabled && id == activeTplId;
                final inRot = _tplRotEnabled && _tplRotIds.contains(id);
                final rotPos = inRot ? (_tplRotIds.indexOf(id) + 1) : 0;
                final isHighlighted = isSel || inRot;
                final highlightColor = inRot ? const Color(0xFF7C3AED) : TrimixColors.pink;
                final thumbUrl = widget.api.resolveUrl((t['thumbFeedUrl'] ?? '').toString());
                final isCustom = t['isCustom'] == true;
                return Container(
                  width: 196,
                  decoration: BoxDecoration(
                    color: TrimixColors.surface,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: isHighlighted ? highlightColor : TrimixColors.border,
                      width: isHighlighted ? 2.2 : 1,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: isHighlighted
                            ? highlightColor.withValues(alpha: 0.16)
                            : Colors.black.withValues(alpha: 0.04),
                        blurRadius: 12,
                        offset: const Offset(0, 5),
                      ),
                    ],
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            Image.network(
                              thumbUrl,
                              fit: BoxFit.cover,
                              errorBuilder: (_, __, ___) => Container(
                                color: const Color(0xFF141626),
                                alignment: Alignment.center,
                                child: const Icon(CupertinoIcons.photo, color: Colors.white54),
                              ),
                            ),
                            Positioned(
                              top: 8,
                              left: 8,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                                decoration: BoxDecoration(
                                  color: isHighlighted ? highlightColor : Colors.black.withValues(alpha: 0.72),
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  _tplRotEnabled
                                      ? (inRot ? 'Rotación #$rotPos' : (t['badge'] ?? 'PRO').toString())
                                      : (isSel ? 'Activa' : (t['badge'] ?? 'PRO').toString()),
                                  style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w600),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(10),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    (t['name'] ?? 'Plantilla').toString(),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 12.5),
                                  ),
                                ),
                                if (isCustom) ...[
                                  InkWell(
                                    onTap: _busy ? null : () => _renameCustomTemplate(id, (t['name'] ?? '').toString()),
                                    child: const Padding(
                                      padding: EdgeInsets.all(3),
                                      child: Icon(Icons.edit_outlined, size: 15, color: TrimixColors.inkSoft),
                                    ),
                                  ),
                                  InkWell(
                                    onTap: _busy ? null : () => _deleteCustomTemplate(id),
                                    child: const Padding(
                                      padding: EdgeInsets.all(3),
                                      child: Icon(CupertinoIcons.trash, size: 15, color: TrimixColors.danger),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                            const SizedBox(height: 8),
                            SizedBox(
                              width: double.infinity,
                              child: FilledButton(
                                style: FilledButton.styleFrom(
                                  backgroundColor: isHighlighted ? highlightColor : TrimixColors.ink,
                                  padding: const EdgeInsets.symmetric(vertical: 8),
                                  minimumSize: const Size(0, 34),
                                ),
                                onPressed: _busy ? null : () => _selectTemplate(id),
                                child: Text(
                                  _tplRotEnabled
                                      ? (inRot ? 'En rotación' : '+ Incluir')
                                      : (isSel ? 'Elegida' : 'Usar'),
                                  style: const TextStyle(fontSize: 12),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ),

        const SizedBox(height: 16),

        // VISTA PREVIA EN TIEMPO REAL INTEGRADA EN LA PESTAÑA DE DISEÑO
        _buildLivePreviewCard(),

        // OPCIONAL 1 (COLAPSADO): LOGO Y TAMAÑOS DE TODOS LOS TEXTOS SEGÚN LA PLANTILLA
        TrimixCollapsibleCard(
          title: 'Logo y tamaños de todos los textos',
          badge: '${slots.length} textos detectados en esta plantilla · Opcional',
          badgeColor: TrimixColors.pinkDeep,
          icon: CupertinoIcons.textformat_size,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _logoVariant,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Versión de logo en el flyer'),
                items: const [
                  DropdownMenuItem(value: 'auto', child: Text('Automático (Light en claro · Dark en oscuro)')),
                  DropdownMenuItem(value: 'light', child: Text('Siempre Logo Light (Día)')),
                  DropdownMenuItem(value: 'dark', child: Text('Siempre Logo Dark (Noche)')),
                  DropdownMenuItem(value: 'none', child: Text('Sin logo')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _logoVariant = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
              const SizedBox(height: 10),
              Text('Tamaño del logo: ${(_logoScale * 100).round()}%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
              Slider(
                value: _logoScale,
                min: 0.6,
                max: 1.8,
                divisions: 24,
                activeColor: TrimixColors.pink,
                onChanged: (v) => setState(() => _logoScale = v),
                onChangeEnd: (_) => _saveFlyerStyleConfig(),
              ),
              Row(
                children: [
                  Expanded(
                    child: Text('Escala general de textos: ${(_fontScale * 100).round()}%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                  ),
                  TextButton(
                    onPressed: () {
                      setState(() {
                        _fontScale = 1.0;
                        _textSizes = _textSizes.map((k, _) => MapEntry(k, 1.0));
                      });
                      _saveFlyerStyleConfig();
                    },
                    child: const Text('Restablecer', style: TextStyle(fontSize: 11.5)),
                  ),
                ],
              ),
              Slider(
                value: _fontScale,
                min: 0.65,
                max: 1.65,
                divisions: 20,
                activeColor: TrimixColors.pink,
                onChanged: (v) => setState(() => _fontScale = v),
                onChangeEnd: (_) => _saveFlyerStyleConfig(),
              ),
              const Divider(height: 18, color: TrimixColors.border),
              Text(
                'Textos de "${(_activeTemplateObj?['name'] ?? activeTplId)}"',
                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: TrimixColors.ink),
              ),
              const SizedBox(height: 6),
              for (final s in slots) ...[
                Text(
                  '${s['label']}: ${((_textSizes[s['id']!] ?? 1.0) * 100).round()}%',
                  style: const TextStyle(fontSize: 12, color: TrimixColors.inkSoft),
                ),
                Slider(
                  value: (_textSizes[s['id']!] ?? 1.0).clamp(0.55, 1.85),
                  min: 0.55,
                  max: 1.85,
                  divisions: 26,
                  activeColor: TrimixColors.violet,
                  onChanged: (v) => setState(() => _textSizes[s['id']!] = v),
                  onChangeEnd: (_) => _saveFlyerStyleConfig(),
                ),
              ],
            ],
          ),
        ),

        // OPCIONAL 2 (COLAPSADO): PALETAS DE COLOR DEL FLYER (48 PALETAS · DEGRADADO O COLOR FIJO)
        TrimixCollapsibleCard(
          title: 'Paletas de color del Flyer (48 paletas Pro)',
          badge: flyerColorBadge,
          badgeColor: _colorVarMode == 'random' ? TrimixColors.ok : TrimixColors.muted,
          icon: CupertinoIcons.color_filter,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 10),
              const Text(
                'Combina 48 paletas profesionales en degradado (1 o más tonos según la plantilla) o en color fijo uniforme, sin alterar tu logo ni fotos.',
                style: TextStyle(fontSize: 12, color: TrimixColors.muted, height: 1.4),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _colorVarMode,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Modo de color'),
                items: const [
                  DropdownMenuItem(value: 'original', child: Text('Colores originales de la plantilla')),
                  DropdownMenuItem(value: 'random', child: Text('Paletas de color aleatorias (48 paletas Pro)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _colorVarMode = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _colorVarFill,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Acabado de color'),
                items: const [
                  DropdownMenuItem(value: 'gradient', child: Text('Degradado profesional (1 o más colores)')),
                  DropdownMenuItem(value: 'solid', child: Text('Color fijo uniforme (fondo sólido)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _colorVarFill = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
              if (_colorVarMode == 'random') ...[
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _colorVarFreq,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Frecuencia de cambio'),
                  items: const [
                    DropdownMenuItem(value: 'per_piece', child: Text('Diferente en cada Historia y Post del día')),
                    DropdownMenuItem(value: 'daily', child: Text('Cambiar 1 vez al día (mismo color hoy)')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _colorVarFreq = v);
                      _saveFlyerStyleConfig();
                    }
                  },
                ),
                const SizedBox(height: 6),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  activeTrackColor: TrimixColors.pink,
                  title: const Text('Sincronizar también con el Video Reel', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                  value: _colorApplyReel,
                  onChanged: (v) {
                    setState(() => _colorApplyReel = v);
                    _saveFlyerStyleConfig();
                  },
                ),
              ],
            ],
          ),
        ),

        // OPCIONAL 3 (COLAPSADO): FOTO DE PRODUCTO PREDETERMINADA
        TrimixCollapsibleCard(
          title: 'Foto de producto en el flyer',
          badge: 'Tamaño, posición y marco · Opcional',
          icon: CupertinoIcons.photo_on_rectangle,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _prodImgSize,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Tamaño predeterminado de foto'),
                items: const [
                  DropdownMenuItem(value: 'compact', child: Text('Compacta (acompaña textos largos)')),
                  DropdownMenuItem(value: 'medium', child: Text('Mediana equilibrada (recomendada)')),
                  DropdownMenuItem(value: 'large', child: Text('Grande protagonista (ropa / catálogo)')),
                  DropdownMenuItem(value: 'hero', child: Text('Escaparate XL (máximo foco visual)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _prodImgSize = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _prodImgPos,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Posición en la plantilla'),
                items: const [
                  DropdownMenuItem(value: 'auto', child: Text('Automática (adaptada a la plantilla)')),
                  DropdownMenuItem(value: 'top_center', child: Text('Arriba centrada')),
                  DropdownMenuItem(value: 'center_float', child: Text('Centro flotante 3D')),
                  DropdownMenuItem(value: 'right_showcase', child: Text('Derecha destacada')),
                  DropdownMenuItem(value: 'left_showcase', child: Text('Izquierda destacada')),
                  DropdownMenuItem(value: 'bottom_feature', child: Text('Inferior sobre el CTA')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _prodImgPos = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _prodImgFrame,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Marco de presentación'),
                items: const [
                  DropdownMenuItem(value: 'card_glass', child: Text('Tarjeta flotante con sombra pro')),
                  DropdownMenuItem(value: 'polaroid', child: Text('Marco editorial limpio')),
                  DropdownMenuItem(value: 'clean_cutout', child: Text('Sin marco (PNG sin fondo)')),
                  DropdownMenuItem(value: 'circle_badge', child: Text('Medallón circular con aro')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _prodImgFrame = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
            ],
          ),
        ),

        // OPCIONAL 4 (COLAPSADO): FLYER ROTATIVO DIARIO
        TrimixCollapsibleCard(
          title: 'Flyer Rotativo diario',
          badge: _tplRotEnabled
              ? 'Activo (${_tplRotIds.isEmpty ? widget.templates.length : _tplRotIds.length} plantillas)'
              : 'Opcional · Cambia diseño cada día',
          badgeColor: _tplRotEnabled ? TrimixColors.violet : TrimixColors.muted,
          icon: CupertinoIcons.arrow_2_circlepath,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                activeTrackColor: TrimixColors.pink,
                title: const Text('Activar rotación diaria de plantillas', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600)),
                subtitle: Text(
                  _tplRotEnabled
                      ? (_tplRotIds.isEmpty
                          ? 'Rotando entre las ${widget.templates.length} plantillas.'
                          : 'Rotando entre ${_tplRotIds.length} elegidas arriba.')
                      : 'Usarás una plantilla diferente cada día en esta página.',
                  style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                ),
                value: _tplRotEnabled,
                onChanged: _busy
                    ? null
                    : (v) {
                        final seed = _tplRotIds.isNotEmpty ? _tplRotIds : [activeTplId];
                        _saveTemplateRotation(v, seed);
                      },
              ),
              if (_tplRotEnabled)
                Wrap(
                  spacing: 8,
                  children: [
                    ActionChip(
                      label: const Text('Todas', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                      onPressed: _busy ? null : () => _saveTemplateRotation(true, widget.templates.map((t) => t['id'].toString()).toList()),
                    ),
                    ActionChip(
                      label: const Text('Limpiar', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                      onPressed: _busy ? null : () => _saveTemplateRotation(true, []),
                    ),
                  ],
                ),
            ],
          ),
        ),

        // OPCIONAL 5 (COLAPSADO): SUBIR A MIS PLANTILLAS
        TrimixCollapsibleCard(
          title: 'Subir tu propia plantilla a Mis Plantillas',
          badge: 'Conversión 1-a-1 editable · Opcional',
          icon: CupertinoIcons.cloud_upload,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 10),
              TextField(
                controller: _customTplNameCtrl,
                decoration: const InputDecoration(
                  labelText: 'Nombre de tu plantilla',
                  hintText: 'Ej: Mi estilo propio',
                ),
              ),
              const SizedBox(height: 10),
              FilledButton.tonalIcon(
                onPressed: _busy ? null : _uploadCustomTemplate,
                icon: const Icon(CupertinoIcons.cloud_upload, size: 17),
                label: const Text('Elegir imagen y convertir'),
              ),
            ],
          ),
        ),

        // OPCIONAL 6 (COLAPSADO): PLANTILLAS GUARDADAS DE DISEÑO DE FLYER (NIVEL CUENTA)
        TrimixPresetTemplateCard(
          api: widget.api,
          activeBrand: widget.activeBrand,
          section: 'flyer_design',
          title: 'Plantillas guardadas de Diseño de Flyer',
          subtitle: 'Guarda plantilla, tamaños de textos, paletas y foto para usarlos en cualquier página.',
          onBeforeSave: () => _saveFlyerStyleConfig(refreshPreview: false),
          onApplied: () async {
            await widget.onRefresh();
            _sync(widget.activeBrand);
          },
        ),

        const Divider(height: 28, color: TrimixColors.border),

        // VIDEO REEL — ESTILO PRINCIPAL + OPCIONES AVANZADAS COLAPSADAS
        const Text(
          'Estilo del Video Reel',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: TrimixColors.ink),
        ),
        const SizedBox(height: 4),
        const Text(
          'Elige el estilo visual de tu Reel. Las paletas aleatorias y ajustes avanzados están minimizados abajo.',
          style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
        ),
        const SizedBox(height: 12),

        if (!_reelRotEnabled && widget.reelStyles.isNotEmpty) ...[
          DropdownButtonFormField<String>(
            initialValue: widget.reelStyles.any((s) => s['id'].toString() == _reelStyle)
                ? _reelStyle
                : widget.reelStyles.first['id'].toString(),
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Estilo predeterminado del Reel'),
            items: widget.reelStyles
                .map((s) => DropdownMenuItem<String>(
                      value: s['id'].toString(),
                      child: Text('${s['name']} (${s['badge'] ?? 'Reel'})', overflow: TextOverflow.ellipsis),
                    ))
                .toList(),
            onChanged: _busy
                ? null
                : (v) {
                    if (v != null) _saveReelConfig(v);
                  },
          ),
          const SizedBox(height: 12),
        ],

        SizedBox(
          height: 130,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            itemCount: widget.reelStyles.length,
            separatorBuilder: (_, __) => const SizedBox(width: 10),
            itemBuilder: (_, idx) {
              final st = widget.reelStyles[idx];
              final id = st['id'].toString();
              final isSel = !_reelRotEnabled && id == _reelStyle;
              final inRot = _reelRotEnabled && _reelRotStyles.contains(id);
              final isOn = isSel || inRot;
              final accentColor = inRot ? const Color(0xFF7C3AED) : TrimixColors.pink;
              return GestureDetector(
                onTap: _busy
                    ? null
                    : () {
                        if (_reelRotEnabled) {
                          final next = List<String>.from(_reelRotStyles);
                          if (next.contains(id)) {
                            next.remove(id);
                          } else {
                            next.add(id);
                          }
                          _saveReelConfig(null, true, next);
                        } else {
                          _saveReelConfig(id);
                        }
                      },
                child: Container(
                  width: 210,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: isOn ? accentColor.withValues(alpha: 0.09) : TrimixColors.surface,
                    borderRadius: BorderRadius.circular(15),
                    border: Border.all(
                      color: isOn ? accentColor : TrimixColors.border,
                      width: isOn ? 2 : 1,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              (st['name'] ?? id).toString(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 12.5),
                            ),
                          ),
                          const SizedBox(width: 4),
                          TrimixStatusChip(
                            label: _reelRotEnabled
                                ? (inRot ? 'Rot #${_reelRotStyles.indexOf(id) + 1}' : '+')
                                : (isSel ? 'Activo' : (st['badge'] ?? 'Reel').toString()),
                            color: isOn ? TrimixColors.ok : TrimixColors.pink,
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Expanded(
                        child: Text(
                          (st['desc'] ?? '').toString(),
                          maxLines: 4,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted, height: 1.32),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),

        const SizedBox(height: 14),

        // OPCIONAL REEL 1 (COLAPSADO): PALETAS DE COLOR DEL REEL (48 PALETAS · DEGRADADO O COLOR FIJO)
        TrimixCollapsibleCard(
          title: 'Paletas de color del Video Reel (48 paletas Pro)',
          badge: reelColorBadge,
          badgeColor: _reelColorMode == 'random' ? TrimixColors.ok : TrimixColors.muted,
          icon: CupertinoIcons.paintbrush,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 10),
              const Text(
                'Aplica al Video Reel paletas aleatorias profesionales (48 combinaciones) en degradado o color fijo uniforme.',
                style: TextStyle(fontSize: 12, color: TrimixColors.muted, height: 1.4),
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _reelColorMode,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Modo de color del Reel'),
                items: const [
                  DropdownMenuItem(value: 'original', child: Text('Colores propios del estilo de Reel')),
                  DropdownMenuItem(value: 'random', child: Text('Paletas de color aleatorias (48 paletas Pro)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _reelColorMode = v);
                    _saveReelConfig();
                  }
                },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _reelColorFill,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Acabado de fondo del Reel'),
                items: const [
                  DropdownMenuItem(value: 'gradient', child: Text('Degradado profesional (1 o más colores)')),
                  DropdownMenuItem(value: 'solid', child: Text('Color fijo uniforme (fondo sólido)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _reelColorFill = v);
                    _saveReelConfig();
                  }
                },
              ),
              if (_reelColorMode == 'random') ...[
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _reelColorFreq,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Frecuencia en el Reel'),
                  items: const [
                    DropdownMenuItem(value: 'per_piece', child: Text('Paleta nueva distinta en cada Reel')),
                    DropdownMenuItem(value: 'daily', child: Text('Cambiar 1 vez al día (mismo color hoy)')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _reelColorFreq = v);
                      _saveReelConfig();
                    }
                  },
                ),
              ],
            ],
          ),
        ),

        // OPCIONAL REEL 2 (COLAPSADO): ROTATIVO, PROMPT, DURACIÓN, RITMO, MÚSICA Y SUBTÍTULOS
        TrimixCollapsibleCard(
          title: 'Ajustes avanzados del Video Reel',
          badge: '${_reelDuration}s · Rotativo, Prompt, Música · Opcional',
          icon: CupertinoIcons.slider_horizontal_3,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                activeTrackColor: TrimixColors.violet,
                title: const Text('Reel Rotativo diario', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600)),
                subtitle: Text(
                  _reelRotEnabled
                      ? 'Alterna un estilo de Reel distinto cada día.'
                      : 'Actívalo para variar el estilo de video cada día.',
                  style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                ),
                value: _reelRotEnabled,
                onChanged: _busy
                    ? null
                    : (v) {
                        final seed = _reelRotStyles.isNotEmpty ? _reelRotStyles : [_reelStyle];
                        _saveReelConfig(null, v, seed);
                      },
              ),
              if (_reelRotEnabled)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Wrap(
                    spacing: 8,
                    children: [
                      ActionChip(
                        label: const Text('Todos', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                        onPressed: _busy ? null : () => _saveReelConfig(null, true, widget.reelStyles.map((s) => s['id'].toString()).toList()),
                      ),
                      ActionChip(
                        label: const Text('Limpiar', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                        onPressed: _busy ? null : () => _saveReelConfig(null, true, []),
                      ),
                    ],
                  ),
                ),
              TextField(
                controller: _reelPromptCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Prompt del Video Reel (Prioridad #1)',
                  hintText: 'Ej: Historia 3D explicando en 3 pasos cómo pedir online...',
                ),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  _presetChip('Historia 3D inspiradora',
                      'Historia emotiva en animación 3D donde se abren nuevas puertas hacia una solución rápida y confiable.'),
                  _presetChip('Explicación en 3 pasos',
                      'Explica en 3 pasos simples cómo solicitar el servicio desde el celular sin filas ni demoras.'),
                  _presetChip('Problema → Solución',
                      'Muestra el problema común de esperar horas y cómo entregamos todo rápido.'),
                ],
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _reelDuration,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Duración exacta del video'),
                items: const [
                  DropdownMenuItem(value: 8, child: Text('8 segundos (impacto rápido)')),
                  DropdownMenuItem(value: 10, child: Text('10 segundos (ágil)')),
                  DropdownMenuItem(value: 12, child: Text('12 segundos (estándar Reels)')),
                  DropdownMenuItem(value: 15, child: Text('15 segundos (detallado)')),
                  DropdownMenuItem(value: 20, child: Text('20 segundos (storytelling)')),
                  DropdownMenuItem(value: 30, child: Text('30 segundos (explicación completa)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _reelDuration = v);
                    _saveReelConfig();
                  }
                },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _reelPace,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Ritmo visual'),
                items: const [
                  DropdownMenuItem(value: 'energetic', child: Text('Energético')),
                  DropdownMenuItem(value: 'balanced', child: Text('Equilibrado')),
                  DropdownMenuItem(value: 'cinematic', child: Text('Cinematográfico')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _reelPace = v);
                    _saveReelConfig();
                  }
                },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: const [
                  'upbeat_pop',
                  'electronic_trap',
                  'cinematic_epic',
                  'lofi_chill',
                  'corporate_clean',
                  'latin_urban',
                  'silent'
                ].contains(_reelAudio)
                    ? _reelAudio
                    : 'upbeat_pop',
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Música'),
                items: const [
                  DropdownMenuItem(value: 'upbeat_pop', child: Text('Pop Energético')),
                  DropdownMenuItem(value: 'electronic_trap', child: Text('Electrónica / Trap')),
                  DropdownMenuItem(value: 'cinematic_epic', child: Text('Cinematográfico')),
                  DropdownMenuItem(value: 'lofi_chill', child: Text('Lo-Fi / Chill')),
                  DropdownMenuItem(value: 'corporate_clean', child: Text('Corporativo')),
                  DropdownMenuItem(value: 'latin_urban', child: Text('Urbano Latino')),
                  DropdownMenuItem(value: 'silent', child: Text('Sin música')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _reelAudio = v);
                    _saveReelConfig();
                  }
                },
              ),
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                activeTrackColor: TrimixColors.pink,
                title: const Text('Subtítulos cinéticos palabra por palabra', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                value: _reelCaptions,
                onChanged: (v) {
                  setState(() => _reelCaptions = v);
                  _saveReelConfig();
                },
              ),
              const SizedBox(height: 6),
              OutlinedButton.icon(
                onPressed: _busy ? null : () => _saveReelConfig(),
                icon: const Icon(CupertinoIcons.checkmark_alt, size: 17),
                label: const Text('Guardar ajustes de Reel'),
              ),
            ],
          ),
        ),

        // OPCIONAL REEL 3 (COLAPSADO): PLANTILLAS GUARDADAS DE VIDEO REEL (NIVEL CUENTA)
        TrimixPresetTemplateCard(
          api: widget.api,
          activeBrand: widget.activeBrand,
          section: 'reel_design',
          title: 'Plantillas guardadas de Video Reel',
          subtitle: 'Guarda estilo, paletas, duración y música para aplicar en cualquier página.',
          onBeforeSave: () => _saveReelConfig(),
          onApplied: () async {
            await widget.onRefresh();
            _sync(widget.activeBrand);
          },
        ),

        if (_msg.isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(_msg, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep)),
        ],

        TrimixStepNavBar(
          onBack: widget.onBack,
          nextLabel: 'Siguiente: Publicar',
          onNext: widget.onNext,
        ),
      ],
    );
  }

  Widget _presetChip(String label, String text) {
    return ActionChip(
      label: Text(label, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
      onPressed: () {
        setState(() => _reelPromptCtrl.text = text);
        _saveReelConfig();
      },
    );
  }
}
