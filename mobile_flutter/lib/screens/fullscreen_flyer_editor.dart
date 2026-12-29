import 'dart:async';
import 'dart:ui';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class FullscreenFlyerEditorResult {
  final String format;
  final String templateId;
  final String logoVariant;
  final double logoScale;
  final double fontScale;
  final Map<String, double> textSizes;
  final String colorMode;
  final String colorFreq;
  final String colorFill;
  final int seedSalt;
  final int prodImgX;
  final int prodImgY;
  final int prodImgSizePct;
  final String prodImgFrameMode;
  final String prodImgWrapMode;
  final int prodImgBorderWidth;
  final int prodImgBorderRadius;
  final String prodImgBorderColor;
  final Map<String, dynamic>? updatedCopyDraft;
  final bool copyDraftEdited;

  const FullscreenFlyerEditorResult({
    required this.format,
    required this.templateId,
    required this.logoVariant,
    required this.logoScale,
    required this.fontScale,
    required this.textSizes,
    required this.colorMode,
    required this.colorFreq,
    required this.colorFill,
    required this.seedSalt,
    required this.prodImgX,
    required this.prodImgY,
    required this.prodImgSizePct,
    required this.prodImgFrameMode,
    required this.prodImgWrapMode,
    required this.prodImgBorderWidth,
    required this.prodImgBorderRadius,
    required this.prodImgBorderColor,
    this.updatedCopyDraft,
    this.copyDraftEdited = false,
  });
}

/// Estudio interactivo en pantalla completa (Historias 3 juntas o de a una + Post 1:1) con:
/// - Barra de herramientas flotante cristalina transparente (estilo GitHub Mobile) que deja ver el diseño en vivo.
/// - Presión de 2 segundos sobre la imagen del producto para agarrarla y arrastrarla libremente.
/// - Todas las herramientas de customización (Foto, Textos + edición en vivo, Colores, Logo y Plantilla) + Aplicar/Descartar.
class FullscreenFlyerEditor extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic> activeBrand;
  final List<Map<String, dynamic>> templates;
  final List<Map<String, String>> textSlots;
  final String initialFormat;
  final String initialTemplateId;
  final String logoVariant;
  final double logoScale;
  final double fontScale;
  final Map<String, double> textSizes;
  final String colorMode;
  final String colorFreq;
  final String colorFill;
  final List<String> gradientColors;
  final int seedSalt;
  final int prodImgX;
  final int prodImgY;
  final int prodImgSizePct;
  final String prodImgFrameMode;
  final String prodImgWrapMode;
  final int prodImgBorderWidth;
  final int prodImgBorderRadius;
  final String prodImgBorderColor;
  final Map<String, dynamic>? initialCopyDraft;
  final Future<void> Function() onRefreshBrand;

  const FullscreenFlyerEditor({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.templates,
    required this.textSlots,
    required this.initialFormat,
    required this.initialTemplateId,
    required this.logoVariant,
    required this.logoScale,
    required this.fontScale,
    required this.textSizes,
    required this.colorMode,
    required this.colorFreq,
    required this.colorFill,
    required this.gradientColors,
    required this.seedSalt,
    required this.prodImgX,
    required this.prodImgY,
    required this.prodImgSizePct,
    required this.prodImgFrameMode,
    required this.prodImgWrapMode,
    required this.prodImgBorderWidth,
    required this.prodImgBorderRadius,
    required this.prodImgBorderColor,
    this.initialCopyDraft,
    required this.onRefreshBrand,
  });

  @override
  State<FullscreenFlyerEditor> createState() => _FullscreenFlyerEditorState();
}

class _FullscreenFlyerEditorState extends State<FullscreenFlyerEditor> with SingleTickerProviderStateMixin {
  static const List<Map<String, dynamic>> _borderColorChoices = [
    {'hex': '#ffffff', 'label': 'Blanco', 'color': Color(0xFFFFFFFF)},
    {'hex': '#0f172a', 'label': 'Negro', 'color': Color(0xFF0F172A)},
    {'hex': '#ec4899', 'label': 'Rosa', 'color': Color(0xFFEC4899)},
    {'hex': '#f59e0b', 'label': 'Dorado', 'color': Color(0xFFF59E0B)},
    {'hex': '#8b5cf6', 'label': 'Violeta', 'color': Color(0xFF8B5CF6)},
  ];

  late String _format;
  late String _templateId;
  late String _logoVariant;
  late double _logoScale;
  late double _fontScale;
  late Map<String, double> _textSizes;
  late String _colorMode;
  late String _colorFreq;
  late String _colorFill;
  late int _seedSalt;
  late int _prodImgX;
  late int _prodImgY;
  late int _prodImgSizePct;
  late String _prodImgFrameMode;
  late String _prodImgWrapMode;
  late int _prodImgBorderWidth;
  late int _prodImgBorderRadius;
  late String _prodImgBorderColor;

  String _scope = 'stories_all'; // 'stories_all' | 'story_0' | 'story_1' | 'story_2' | 'feed'
  int _previewSlideIndex = 0; // 0 | 1 | 2
  bool _dirty = false;
  bool _copyEdited = false;
  Map<String, dynamic>? _copyDraft;
  Map<String, Map<String, dynamic>> _storyOverrides = {};
  Map<String, dynamic>? _feedOverride;

  bool _hasProductPhoto = false;
  String _activePhotoProductId = '';
  String _activeTool = '';
  String _previewUrl = '';
  bool _previewLoading = false;
  int _rev = 1;
  Timer? _debounce;

  final _liveHeadlineCtrl = TextEditingController();
  final _liveAccentCtrl = TextEditingController();
  final _liveCtaCtrl = TextEditingController();

  // Estado de presión de 2 segundos para agarrar y mover la imagen
  bool _photoGrabbed = false;
  bool _draggingNow = false;
  Timer? _holdTimer;
  Offset? _holdOrigin;
  Offset? _holdRingPos;
  late AnimationController _holdRingCtrl;

  Map<String, dynamic> _cloneMap(Map raw) {
    final out = <String, dynamic>{};
    raw.forEach((k, v) {
      if (v is Map) {
        out[k.toString()] = _cloneMap(v);
      } else if (v is List) {
        out[k.toString()] = v.map((e) => e is Map ? _cloneMap(e) : e).toList();
      } else {
        out[k.toString()] = v;
      }
    });
    return out;
  }

  int get _effectiveSlideIndex {
    if (_scope == 'story_0') return 0;
    if (_scope == 'story_1') return 1;
    if (_scope == 'story_2') return 2;
    if (_scope == 'feed') return 0;
    return _previewSlideIndex;
  }

  @override
  void initState() {
    super.initState();
    _initFromWidget();
    _holdRingCtrl = AnimationController(vsync: this, duration: const Duration(seconds: 2));
    _loadCopyDraftIfNeeded();
    _triggerPreview(immediate: true);
  }

  void _initFromWidget() {
    _format = widget.initialFormat;
    _scope = widget.initialFormat == 'feed' ? 'feed' : 'stories_all';
    _previewSlideIndex = 0;
    _templateId = widget.initialTemplateId;
    _logoVariant = widget.logoVariant;
    _logoScale = widget.logoScale;
    _fontScale = widget.fontScale;
    _textSizes = Map<String, double>.from(widget.textSizes);
    _colorMode = widget.colorMode;
    _colorFreq = widget.colorFreq;
    _colorFill = widget.colorFill;
    _seedSalt = widget.seedSalt;
    _prodImgX = widget.prodImgX;
    _prodImgY = widget.prodImgY;
    _prodImgSizePct = widget.prodImgSizePct;
    _prodImgFrameMode = widget.prodImgFrameMode;
    _prodImgWrapMode = widget.prodImgWrapMode;
    _prodImgBorderWidth = widget.prodImgBorderWidth;
    _prodImgBorderRadius = widget.prodImgBorderRadius;
    _prodImgBorderColor = widget.prodImgBorderColor;

    final fsc = (widget.activeBrand['flyerStyleConfig'] as Map<String, dynamic>?) ?? {};
    final rawSO = fsc['storyOverrides'];
    _storyOverrides = {};
    if (rawSO is Map) {
      rawSO.forEach((k, v) {
        if (v is Map) _storyOverrides[k.toString()] = _cloneMap(v);
      });
    }
    _feedOverride = fsc['feedOverride'] is Map ? _cloneMap(fsc['feedOverride'] as Map) : null;
    _copyDraft = widget.initialCopyDraft != null ? _cloneMap(widget.initialCopyDraft!) : null;
    _dirty = false;
    _copyEdited = false;

    final prods = (widget.activeBrand['products'] as List<dynamic>?) ?? [];
    for (final p in prods) {
      if (p is Map && (p['imageUrl'] ?? '').toString().isNotEmpty) {
        _hasProductPhoto = true;
        _activePhotoProductId = (p['id'] ?? '').toString();
        break;
      }
    }
    _syncLiveCopyControllers();
  }

  Future<void> _loadCopyDraftIfNeeded() async {
    if (_copyDraft != null) return;
    final bid = (widget.activeBrand['id'] ?? '').toString();
    if (bid.isEmpty || bid == 'demo-page') return;
    try {
      final res = await widget.api.previewBatchCopy(brandId: bid);
      if (res['draft'] is Map && mounted) {
        setState(() {
          _copyDraft = _cloneMap(res['draft'] as Map);
          _syncLiveCopyControllers();
        });
      }
    } catch (_) {}
  }

  Map<String, dynamic>? _activeCopySlot() {
    final d = _copyDraft;
    if (d == null) return null;
    if (_format == 'feed') return d['feed'] is Map<String, dynamic> ? d['feed'] as Map<String, dynamic> : null;
    final stories = (d['stories'] as List<dynamic>?) ?? [];
    final idx = _effectiveSlideIndex;
    if (idx >= 0 && idx < stories.length && stories[idx] is Map<String, dynamic>) {
      return stories[idx] as Map<String, dynamic>;
    }
    return stories.isNotEmpty && stories.first is Map<String, dynamic> ? stories.first as Map<String, dynamic> : null;
  }

  void _syncLiveCopyControllers() {
    final slot = _activeCopySlot();
    _liveHeadlineCtrl.text = (slot?['headline'] ?? '').toString();
    _liveAccentCtrl.text = (slot?['accent'] ?? '').toString();
    _liveCtaCtrl.text = (slot?['ctaLabel'] ?? '').toString();
  }

  void _loadScopeValuesIntoState() {
    final fsc = (widget.activeBrand['flyerStyleConfig'] as Map<String, dynamic>?) ?? {};
    Map<String, dynamic>? ov;
    if (_scope == 'feed') {
      ov = _feedOverride;
    } else if (_scope.startsWith('story_')) {
      ov = _storyOverrides['$_effectiveSlideIndex'];
    }
    if (ov != null) {
      if (ov['templateId'] is String && (ov['templateId'] as String).isNotEmpty) {
        _templateId = ov['templateId'].toString();
      }
      if (ov['logoVariant'] is String) _logoVariant = ov['logoVariant'].toString();
      if (ov['logoScale'] is num) _logoScale = (ov['logoScale'] as num).toDouble().clamp(0.6, 1.8);
      if (ov['fontScale'] is num) _fontScale = (ov['fontScale'] as num).toDouble().clamp(0.65, 1.65);
      if (ov['textSizes'] is Map) {
        (ov['textSizes'] as Map).forEach((k, v) {
          if (v is num) _textSizes[k.toString()] = v.toDouble().clamp(0.55, 1.85);
        });
      }
      if (ov['colorVariation'] is Map) {
        final cv = ov['colorVariation'] as Map;
        if (cv['mode'] != null) _colorMode = cv['mode'].toString();
        if (cv['frequency'] != null) _colorFreq = cv['frequency'].toString();
        if (cv['fillMode'] != null) _colorFill = cv['fillMode'].toString();
      }
      if (ov['productImageConfig'] is Map) {
        final pic = ov['productImageConfig'] as Map;
        if (pic['posX'] is num) _prodImgX = (pic['posX'] as num).round().clamp(8, 92);
        if (pic['posY'] is num) _prodImgY = (pic['posY'] as num).round().clamp(10, 88);
        if (pic['sizePct'] is num) _prodImgSizePct = (pic['sizePct'] as num).round().clamp(16, 72);
        if (pic['frameMode'] != null) _prodImgFrameMode = pic['frameMode'].toString();
        if (pic['wrapMode'] != null) _prodImgWrapMode = pic['wrapMode'].toString();
        if (pic['borderWidth'] is num) _prodImgBorderWidth = (pic['borderWidth'] as num).round().clamp(0, 24);
        if (pic['borderRadius'] is num) _prodImgBorderRadius = (pic['borderRadius'] as num).round().clamp(0, 50);
        if (pic['borderColor'] != null) _prodImgBorderColor = pic['borderColor'].toString();
      }
    } else if (_scope == 'stories_all') {
      _templateId = (widget.activeBrand['storyTemplateId'] ?? widget.initialTemplateId).toString();
      _logoVariant = (fsc['logoVariant'] ?? widget.logoVariant).toString();
    }
    _syncLiveCopyControllers();
  }

  void _recordCurrentScopeOverride() {
    _dirty = true;
    if (_scope == 'stories_all') return;
    final rounded = <String, double>{};
    _textSizes.forEach((k, v) => rounded[k] = double.parse(v.toStringAsFixed(2)));
    final entry = <String, dynamic>{
      'templateId': _templateId,
      'logoVariant': _logoVariant,
      'logoScale': double.parse(_logoScale.toStringAsFixed(2)),
      'fontScale': double.parse(_fontScale.toStringAsFixed(2)),
      'textSizes': rounded,
      'colorVariation': {
        'mode': _colorMode,
        'frequency': _colorFreq,
        'fillMode': _colorFill,
        'applyToReel': true,
        'gradientColors': widget.gradientColors,
      },
      'productImageConfig': {
        'posX': _prodImgX,
        'posY': _prodImgY,
        'sizePct': _prodImgSizePct,
        'frameMode': _prodImgFrameMode,
        'wrapMode': _prodImgWrapMode,
        'borderWidth': _prodImgBorderWidth,
        'borderRadius': _prodImgBorderRadius,
        'borderColor': _prodImgBorderColor,
      },
    };
    if (_scope == 'feed') {
      _feedOverride = entry;
    } else if (_scope.startsWith('story_')) {
      _storyOverrides['$_effectiveSlideIndex'] = entry;
    }
  }

  @override
  void dispose() {
    _holdTimer?.cancel();
    _debounce?.cancel();
    _holdRingCtrl.dispose();
    _liveHeadlineCtrl.dispose();
    _liveAccentCtrl.dispose();
    _liveCtaCtrl.dispose();
    super.dispose();
  }

  void _triggerPreview({bool immediate = false}) {
    _debounce?.cancel();
    void fire() {
      if (!mounted) return;
      _rev += 1;
      final rounded = <String, double>{};
      _textSizes.forEach((k, v) => rounded[k] = double.parse(v.toStringAsFixed(2)));
      final slot = _copyEdited ? _activeCopySlot() : null;
      final url = widget.api.buildLivePreviewImageUrl(
        templateId: _templateId,
        brandId: (widget.activeBrand['id'] ?? '').toString(),
        format: _format,
        slideIndex: _effectiveSlideIndex,
        logoVariant: _logoVariant,
        logoScale: _logoScale,
        fontScale: _fontScale,
        textSizes: rounded,
        colorMode: _colorMode,
        colorFreq: _colorFreq,
        colorFill: _colorFill,
        gradientColors: widget.gradientColors,
        seedSalt: _seedSalt,
        prodImgX: _prodImgX,
        prodImgY: _prodImgY,
        prodImgSizePct: _prodImgSizePct,
        prodImgFrameMode: _prodImgFrameMode,
        prodImgWrapMode: _prodImgWrapMode,
        prodImgBorderWidth: _prodImgBorderWidth,
        prodImgBorderRadius: _prodImgBorderRadius,
        prodImgBorderColor: _prodImgBorderColor,
        overrideHeadline: slot != null ? (slot['headline'] ?? '').toString() : null,
        overrideAccent: slot != null ? (slot['accent'] ?? '').toString() : null,
        overrideCta: slot != null ? (slot['ctaLabel'] ?? '').toString() : null,
        revision: _rev,
      );
      setState(() {
        _previewUrl = url;
        _previewLoading = true;
      });
    }

    if (immediate) {
      fire();
    } else {
      _debounce = Timer(const Duration(milliseconds: 260), fire);
    }
  }

  Future<void> _persistNow() async {
    _recordCurrentScopeOverride();
    final rounded = <String, double>{};
    _textSizes.forEach((k, v) => rounded[k] = double.parse(v.toStringAsFixed(2)));
    final baseFsc = <String, dynamic>{
      'logoVariant': _scope == 'stories_all' ? _logoVariant : (widget.logoVariant),
      'logoScale': double.parse((_scope == 'stories_all' ? _logoScale : widget.logoScale).toStringAsFixed(2)),
      'fontScale': double.parse((_scope == 'stories_all' ? _fontScale : widget.fontScale).toStringAsFixed(2)),
      'textSizes': _scope == 'stories_all' ? rounded : widget.textSizes,
      'colorVariation': {
        'mode': _scope == 'stories_all' ? _colorMode : widget.colorMode,
        'frequency': _scope == 'stories_all' ? _colorFreq : widget.colorFreq,
        'fillMode': _scope == 'stories_all' ? _colorFill : widget.colorFill,
        'applyToReel': true,
        'gradientColors': widget.gradientColors,
      },
      'productImageConfig': _scope == 'stories_all'
          ? {
              'posX': _prodImgX,
              'posY': _prodImgY,
              'sizePct': _prodImgSizePct,
              'frameMode': _prodImgFrameMode,
              'wrapMode': _prodImgWrapMode,
              'borderWidth': _prodImgBorderWidth,
              'borderRadius': _prodImgBorderRadius,
              'borderColor': _prodImgBorderColor,
            }
          : {
              'posX': widget.prodImgX,
              'posY': widget.prodImgY,
              'sizePct': widget.prodImgSizePct,
              'frameMode': widget.prodImgFrameMode,
              'wrapMode': widget.prodImgWrapMode,
              'borderWidth': widget.prodImgBorderWidth,
              'borderRadius': widget.prodImgBorderRadius,
              'borderColor': widget.prodImgBorderColor,
            },
      'storyOverrides': _storyOverrides,
      if (_feedOverride != null) 'feedOverride': _feedOverride,
    };
    try {
      await widget.api.saveBrand({
        'id': widget.activeBrand['id'],
        if (_scope == 'stories_all') 'storyTemplateId': _templateId,
        if (_scope == 'stories_all' && _feedOverride == null) 'feedTemplateId': _templateId,
        if (_feedOverride?['templateId'] != null) 'feedTemplateId': _feedOverride!['templateId'],
        'flyerStyleConfig': baseFsc,
      });
      if (mounted) setState(() => _dirty = false);
    } catch (_) {}
  }

  void _discardAll() {
    setState(() {
      _initFromWidget();
    });
    _triggerPreview(immediate: true);
  }

  void _cancelHold() {
    _holdTimer?.cancel();
    _holdTimer = null;
    _holdRingCtrl.stop();
    _holdRingCtrl.reset();
    if (_holdRingPos != null && mounted) {
      setState(() => _holdRingPos = null);
    }
  }

  void _onPointerDownCanvas(PointerDownEvent ev, Size stageSize) {
    if (!_hasProductPhoto) return;
    if (_photoGrabbed) {
      setState(() {
        _draggingNow = true;
        _prodImgX = ((ev.localPosition.dx / stageSize.width) * 100).round().clamp(8, 92);
        _prodImgY = ((ev.localPosition.dy / stageSize.height) * 100).round().clamp(10, 88);
      });
      return;
    }

    _holdOrigin = ev.localPosition;
    setState(() => _holdRingPos = ev.localPosition);
    _holdRingCtrl.forward(from: 0);
    _holdTimer?.cancel();
    _holdTimer = Timer(const Duration(seconds: 2), () {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      setState(() {
        _holdRingPos = null;
        _photoGrabbed = true;
        _draggingNow = true;
      });
    });
  }

  void _onPointerMoveCanvas(PointerMoveEvent ev, Size stageSize) {
    if (_photoGrabbed && _draggingNow) {
      setState(() {
        _prodImgX = ((ev.localPosition.dx / stageSize.width) * 100).round().clamp(8, 92);
        _prodImgY = ((ev.localPosition.dy / stageSize.height) * 100).round().clamp(10, 88);
      });
      return;
    }
    if (_holdTimer != null && _holdOrigin != null) {
      if ((ev.localPosition - _holdOrigin!).distance > 28) {
        _cancelHold();
      }
    }
  }

  void _onPointerUpCanvas() {
    _cancelHold();
    if (_draggingNow) {
      setState(() {
        _draggingNow = false;
        _recordCurrentScopeOverride();
      });
      _triggerPreview(immediate: true);
    }
  }

  Future<void> _closeAndSave() async {
    if (_dirty) {
      await _persistNow();
      await widget.onRefreshBrand();
    }
    if (!mounted) return;
    Navigator.of(context).pop(
      FullscreenFlyerEditorResult(
        format: _format,
        templateId: _templateId,
        logoVariant: _logoVariant,
        logoScale: _logoScale,
        fontScale: _fontScale,
        textSizes: _textSizes,
        colorMode: _colorMode,
        colorFreq: _colorFreq,
        colorFill: _colorFill,
        seedSalt: _seedSalt,
        prodImgX: _prodImgX,
        prodImgY: _prodImgY,
        prodImgSizePct: _prodImgSizePct,
        prodImgFrameMode: _prodImgFrameMode,
        prodImgWrapMode: _prodImgWrapMode,
        prodImgBorderWidth: _prodImgBorderWidth,
        prodImgBorderRadius: _prodImgBorderRadius,
        prodImgBorderColor: _prodImgBorderColor,
        updatedCopyDraft: _copyDraft,
        copyDraftEdited: _copyEdited,
      ),
    );
  }

  /// Superficie cristalina transparente (estilo GitHub Mobile) que deja ver el flyer en vivo detrás.
  Widget _glassPill({required Widget child, EdgeInsetsGeometry padding = const EdgeInsets.symmetric(horizontal: 10, vertical: 8), double radius = 24}) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 24, sigmaY: 24),
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                const Color(0x66161C2E),
                const Color(0x4D0D111E),
              ],
            ),
            borderRadius: BorderRadius.circular(radius),
            border: Border.all(color: Colors.white.withValues(alpha: 0.28), width: 1),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.28),
                blurRadius: 24,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: child,
        ),
      ),
    );
  }

  Widget _buildFloatingDrawer() {
    if (_activeTool.isEmpty) return const SizedBox.shrink();

    Widget content;
    if (_activeTool == 'photo') {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader('Foto de producto (mantén 2s para mover)'),
          Text('Tamaño de imagen: $_prodImgSizePct%', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
          Slider(
            value: _prodImgSizePct.toDouble(),
            min: 16,
            max: 72,
            divisions: 28,
            activeColor: TrimixColors.pink,
            onChanged: (v) => setState(() => _prodImgSizePct = v.round()),
            onChangeEnd: (_) {
              _triggerPreview(immediate: true);
              setState(() => _recordCurrentScopeOverride());
            },
          ),
          const Text('Ajuste con el contenido:', style: TextStyle(color: Colors.white70, fontSize: 11.5, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: _darkPillChoice(
                  label: 'Ajuste estrecho',
                  selected: _prodImgWrapMode != 'front',
                  onTap: () {
                    setState(() => _prodImgWrapMode = 'tight');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _darkPillChoice(
                  label: 'Al frente',
                  selected: _prodImgWrapMode == 'front',
                  onTap: () {
                    setState(() => _prodImgWrapMode = 'front');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          const Text('Marco de la imagen:', style: TextStyle(color: Colors.white70, fontSize: 11.5, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: _darkPillChoice(
                  label: 'Con marco',
                  selected: _prodImgFrameMode == 'framed',
                  onTap: () {
                    setState(() => _prodImgFrameMode = 'framed');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _darkPillChoice(
                  label: 'Difuminado',
                  selected: _prodImgFrameMode == 'feathered',
                  onTap: () {
                    setState(() => _prodImgFrameMode = 'feathered');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _darkPillChoice(
                  label: 'Sin marco',
                  selected: _prodImgFrameMode == 'none',
                  onTap: () {
                    setState(() => _prodImgFrameMode = 'none');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
            ],
          ),
          if (_prodImgFrameMode == 'framed') ...[
            const SizedBox(height: 8),
            Text('Grosor del borde: ${_prodImgBorderWidth}px', style: const TextStyle(color: Colors.white, fontSize: 12)),
            Slider(
              value: _prodImgBorderWidth.toDouble(),
              min: 0,
              max: 24,
              divisions: 24,
              activeColor: TrimixColors.pink,
              onChanged: (v) => setState(() => _prodImgBorderWidth = v.round()),
              onChangeEnd: (_) {
                _triggerPreview(immediate: true);
                setState(() => _recordCurrentScopeOverride());
              },
            ),
            Wrap(
              spacing: 8,
              children: [
                for (final bc in _borderColorChoices)
                  GestureDetector(
                    onTap: () {
                      setState(() => _prodImgBorderColor = bc['hex'] as String);
                      _triggerPreview(immediate: true);
                      setState(() => _recordCurrentScopeOverride());
                    },
                    child: Container(
                      width: 26,
                      height: 26,
                      decoration: BoxDecoration(
                        color: bc['color'] as Color,
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: _prodImgBorderColor == bc['hex'] ? TrimixColors.pink : Colors.white54,
                          width: _prodImgBorderColor == bc['hex'] ? 2.5 : 1,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ],
          if (_prodImgFrameMode != 'feathered') ...[
            const SizedBox(height: 6),
            Text('Esquinas redondeadas: $_prodImgBorderRadius%', style: const TextStyle(color: Colors.white, fontSize: 12)),
            Slider(
              value: _prodImgBorderRadius.toDouble(),
              min: 0,
              max: 50,
              divisions: 25,
              activeColor: TrimixColors.violet,
              onChanged: (v) => setState(() => _prodImgBorderRadius = v.round()),
              onChangeEnd: (_) {
                _triggerPreview(immediate: true);
                setState(() => _recordCurrentScopeOverride());
              },
            ),
          ],
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              FilledButton.tonalIcon(
                onPressed: () async {
                  final prods = (widget.activeBrand['products'] as List<dynamic>?) ?? [];
                  final targetId = _activePhotoProductId.isNotEmpty
                      ? _activePhotoProductId
                      : (prods.isNotEmpty ? (prods.first['id'] ?? '').toString() : '');
                  if (targetId.isEmpty) return;
                  final chosen = await showTrimixMediaLibrarySheet(
                    context,
                    api: widget.api,
                    title: 'Biblioteca de Imágenes',
                    selectMode: true,
                  );
                  if (chosen != null && chosen.isNotEmpty) {
                    await widget.api.assignLibraryImageToProduct(widget.activeBrand['id'].toString(), targetId, chosen);
                    await widget.onRefreshBrand();
                    setState(() {
                      _hasProductPhoto = true;
                      _activePhotoProductId = targetId;
                    });
                    _triggerPreview(immediate: true);
                  }
                },
                icon: const Icon(CupertinoIcons.folder, size: 14),
                label: const Text('Biblioteca', style: TextStyle(fontSize: 11.5)),
              ),
              if (_hasProductPhoto && _activePhotoProductId.isNotEmpty)
                TextButton.icon(
                  style: TextButton.styleFrom(foregroundColor: const Color(0xFFFCA5A5)),
                  onPressed: () async {
                    await widget.api.deleteProductImage(widget.activeBrand['id'].toString(), _activePhotoProductId);
                    await widget.onRefreshBrand();
                    setState(() {
                      _hasProductPhoto = false;
                      _photoGrabbed = false;
                    });
                    _triggerPreview(immediate: true);
                  },
                  icon: const Icon(CupertinoIcons.trash, size: 14),
                  label: const Text('Quitar foto', style: TextStyle(fontSize: 11.5)),
                ),
            ],
          ),
        ],
      );
    } else if (_activeTool == 'text') {
      void updateLiveCopy(String field, String val) {
        if (_copyDraft == null) return;
        if (_format == 'feed') {
          if (_copyDraft!['feed'] is Map) (_copyDraft!['feed'] as Map)[field] = val;
        } else if (_scope == 'stories_all') {
          final st = (_copyDraft!['stories'] as List<dynamic>?) ?? [];
          for (final item in st) {
            if (item is Map) item[field] = val;
          }
        } else {
          final slot = _activeCopySlot();
          if (slot != null) slot[field] = val;
        }
        setState(() {
          _copyEdited = true;
          _dirty = true;
        });
        _triggerPreview();
      }

      InputDecoration darkInputDec(String lbl) => InputDecoration(
            labelText: lbl,
            labelStyle: const TextStyle(color: Colors.white70, fontSize: 11.5),
            filled: true,
            fillColor: Colors.white.withValues(alpha: 0.10),
            isDense: true,
            contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10),
              borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.24)),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10),
              borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.24)),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10),
              borderSide: const BorderSide(color: TrimixColors.pink, width: 1.4),
            ),
          );

      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader(
            'Textos y tamaños (${widget.textSlots.length})',
            extraAction: TextButton(
              onPressed: () {
                setState(() {
                  _fontScale = 1.0;
                  _textSizes = _textSizes.map((k, _) => MapEntry(k, 1.0));
                  _recordCurrentScopeOverride();
                });
                _triggerPreview(immediate: true);
              },
              child: const Text('100%', style: TextStyle(color: TrimixColors.pink, fontSize: 11.5)),
            ),
          ),
          if (_copyDraft != null) ...[
            TextField(
              controller: _liveHeadlineCtrl,
              style: const TextStyle(color: Colors.white, fontSize: 12.5),
              decoration: darkInputDec('Titular principal (en vivo)'),
              onChanged: (v) => updateLiveCopy('headline', v),
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _liveAccentCtrl,
                    style: const TextStyle(color: Colors.white, fontSize: 12),
                    decoration: darkInputDec('Subtítulo / Acento'),
                    onChanged: (v) => updateLiveCopy('accent', v),
                  ),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: TextField(
                    controller: _liveCtaCtrl,
                    style: const TextStyle(color: Colors.white, fontSize: 12),
                    decoration: darkInputDec('Botón CTA'),
                    onChanged: (v) => updateLiveCopy('ctaLabel', v),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
          ],
          Text('Escala general: ${(_fontScale * 100).round()}%', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
          Slider(
            value: _fontScale,
            min: 0.65,
            max: 1.65,
            divisions: 20,
            activeColor: TrimixColors.pink,
            onChanged: (v) => setState(() { _fontScale = v; _recordCurrentScopeOverride(); }),
            onChangeEnd: (_) => _triggerPreview(immediate: true),
          ),
          for (final s in widget.textSlots) ...[
            Text('${s['label']}: ${((_textSizes[s['id']!] ?? 1.0) * 100).round()}%', style: const TextStyle(color: Colors.white70, fontSize: 11.5)),
            Slider(
              value: (_textSizes[s['id']!] ?? 1.0).clamp(0.55, 1.85),
              min: 0.55,
              max: 1.85,
              divisions: 26,
              activeColor: TrimixColors.violet,
              onChanged: (v) => setState(() { _textSizes[s['id']!] = v; _recordCurrentScopeOverride(); }),
              onChangeEnd: (_) => _triggerPreview(immediate: true),
            ),
          ],
        ],
      );
    } else if (_activeTool == 'colors') {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader('Colores y degradados'),
          Row(
            children: [
              Expanded(
                child: _darkPillChoice(
                  label: 'Original',
                  selected: _colorMode != 'random',
                  onTap: () {
                    setState(() => _colorMode = 'original');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _darkPillChoice(
                  label: '48 paletas Pro',
                  selected: _colorMode == 'random',
                  onTap: () {
                    setState(() => _colorMode = 'random');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          const Text('Acabado:', style: TextStyle(color: Colors.white70, fontSize: 11.5, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: _darkPillChoice(
                  label: 'Color → color',
                  selected: _colorFill == 'gradient',
                  onTap: () {
                    setState(() => _colorFill = 'gradient');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _darkPillChoice(
                  label: 'Color → transp.',
                  selected: _colorFill == 'gradient_transparent',
                  onTap: () {
                    setState(() => _colorFill = 'gradient_transparent');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _darkPillChoice(
                  label: 'Color fijo',
                  selected: _colorFill == 'solid',
                  onTap: () {
                    setState(() => _colorFill = 'solid');
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
              ),
            ],
          ),
          if (_colorMode == 'random') ...[
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: TrimixColors.pink),
                onPressed: () {
                  setState(() => _seedSalt += 1);
                  _triggerPreview(immediate: true);
                },
                icon: const Icon(CupertinoIcons.sparkles, size: 15),
                label: const Text('Probar otra paleta aleatoria', style: TextStyle(fontSize: 12)),
              ),
            ),
          ],
        ],
      );
    } else if (_activeTool == 'logo') {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader('Logo en el diseño'),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final opt in const [
                ('auto', 'Auto'),
                ('light', 'Light'),
                ('dark', 'Dark'),
                ('none', 'Sin logo'),
              ])
                _darkPillChoice(
                  label: opt.$2,
                  selected: _logoVariant == opt.$1,
                  onTap: () {
                    setState(() => _logoVariant = opt.$1);
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                ),
            ],
          ),
          const SizedBox(height: 10),
          Text('Tamaño del logo: ${(_logoScale * 100).round()}%', style: const TextStyle(color: Colors.white, fontSize: 12)),
          Slider(
            value: _logoScale,
            min: 0.6,
            max: 1.8,
            divisions: 24,
            activeColor: TrimixColors.pink,
            onChanged: (v) => setState(() => _logoScale = v),
            onChangeEnd: (_) {
              _triggerPreview(immediate: true);
              setState(() => _recordCurrentScopeOverride());
            },
          ),
        ],
      );
    } else {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader('Cambiar plantilla en vivo'),
          SizedBox(
            height: 92,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: widget.templates.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (_, idx) {
                final t = widget.templates[idx];
                final id = t['id'].toString();
                final sel = id == _templateId;
                return GestureDetector(
                  onTap: () {
                    setState(() => _templateId = id);
                    _triggerPreview(immediate: true);
                    setState(() => _recordCurrentScopeOverride());
                  },
                  child: Container(
                    width: 78,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: sel ? TrimixColors.pink : Colors.white24, width: sel ? 2.2 : 1),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        Image.network(
                          widget.api.resolveUrl((t['thumbFeedUrl'] ?? '').toString()),
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => Container(color: const Color(0xFF1E293B)),
                        ),
                        Positioned(
                          bottom: 0,
                          left: 0,
                          right: 0,
                          child: Container(
                            color: Colors.black.withValues(alpha: 0.65),
                            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                            child: Text(
                              (t['name'] ?? id).toString(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w600),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      );
    }

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: _glassPill(
        radius: 20,
        padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 235),
          child: SingleChildScrollView(child: content),
        ),
      ),
    );
  }

  Widget _drawerHeader(String title, {Widget? extraAction}) {
    return Row(
      children: [
        Expanded(
          child: Text(title, style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w700)),
        ),
        if (extraAction != null) extraAction,
        IconButton(
          visualDensity: VisualDensity.compact,
          onPressed: () => setState(() => _activeTool = ''),
          icon: const Icon(CupertinoIcons.chevron_down, color: Colors.white70, size: 17),
        ),
      ],
    );
  }

  Widget _darkPillChoice({required String label, required bool selected, required VoidCallback onTap}) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: selected ? TrimixColors.pink : Colors.white.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? TrimixColors.pink : Colors.white24),
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            color: Colors.white,
            fontSize: 11.5,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
      ),
    );
  }

  Widget _dockButton(String toolId, IconData icon, String label) {
    final active = _activeTool == toolId;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _activeTool = active ? '' : toolId),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: const EdgeInsets.symmetric(vertical: 7),
          decoration: BoxDecoration(
            color: active ? TrimixColors.pink.withValues(alpha: 0.88) : Colors.transparent,
            borderRadius: BorderRadius.circular(18),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 20, color: Colors.white),
              const SizedBox(height: 3),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: active ? Colors.white : Colors.white.withValues(alpha: 0.88),
                  fontSize: 10.5,
                  fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final padTop = MediaQuery.paddingOf(context).top;
    final padBottom = MediaQuery.paddingOf(context).bottom;
    final isStory = _format != 'feed';

    return Scaffold(
      backgroundColor: const Color(0xFF090B12),
      body: Stack(
        fit: StackFit.expand,
        children: [
          // 1. Lienzo en pantalla completa (Historia 9:16 o Post 1:1)
          Positioned.fill(
            child: Padding(
              padding: EdgeInsets.fromLTRB(10, padTop + 62, 10, padBottom + 86),
              child: Center(
                child: AspectRatio(
                  aspectRatio: isStory ? (9 / 16) : 1.0,
                  child: LayoutBuilder(
                    builder: (_, constraints) {
                      final stageSize = Size(constraints.maxWidth, constraints.maxHeight);
                      final boxW = (stageSize.width * _prodImgSizePct / 100.0).clamp(44.0, stageSize.width * 0.80);
                      final boxH = isStory ? boxW.clamp(44.0, stageSize.height * 0.48) : boxW;
                      final boxLeft = (stageSize.width * _prodImgX / 100.0) - (boxW / 2);
                      final boxTop = (stageSize.height * _prodImgY / 100.0) - (boxH / 2);

                      return Listener(
                        onPointerDown: (e) => _onPointerDownCanvas(e, stageSize),
                        onPointerMove: (e) => _onPointerMoveCanvas(e, stageSize),
                        onPointerUp: (_) => _onPointerUpCanvas(),
                        onPointerCancel: (_) => _onPointerUpCanvas(),
                        child: Container(
                          decoration: BoxDecoration(
                            color: const Color(0xFF0F172A),
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(
                              color: _photoGrabbed ? TrimixColors.pink : Colors.white.withValues(alpha: 0.16),
                              width: _photoGrabbed ? 2 : 1,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.55),
                                blurRadius: 32,
                                offset: const Offset(0, 12),
                              ),
                            ],
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              if (_previewUrl.isNotEmpty)
                                Image.network(
                                  _previewUrl,
                                  fit: BoxFit.cover,
                                  gaplessPlayback: true,
                                  frameBuilder: (_, child, frame, __) {
                                    if (frame != null && _previewLoading) {
                                      WidgetsBinding.instance.addPostFrameCallback((_) {
                                        if (mounted && _previewLoading) {
                                          setState(() => _previewLoading = false);
                                        }
                                      });
                                    }
                                    return child;
                                  },
                                  errorBuilder: (_, __, ___) {
                                    if (_previewLoading) {
                                      WidgetsBinding.instance.addPostFrameCallback((_) {
                                        if (mounted && _previewLoading) {
                                          setState(() => _previewLoading = false);
                                        }
                                      });
                                    }
                                    return const Center(
                                      child: TrimixBrandEmblem(size: 56),
                                    );
                                  },
                                ),

                              // Marco interactivo de la foto del producto (guía sutil o resaltado al agarrarla)
                              if (_hasProductPhoto)
                                Positioned(
                                  left: boxLeft,
                                  top: boxTop,
                                  width: boxW,
                                  height: boxH,
                                  child: IgnorePointer(
                                    child: AnimatedContainer(
                                      duration: const Duration(milliseconds: 140),
                                      decoration: BoxDecoration(
                                        borderRadius: BorderRadius.circular(14),
                                        border: Border.all(
                                          color: _photoGrabbed
                                              ? TrimixColors.pink
                                              : Colors.white.withValues(alpha: 0.42),
                                          width: _photoGrabbed ? 2.5 : 1.2,
                                        ),
                                        color: _photoGrabbed
                                            ? TrimixColors.pink.withValues(alpha: 0.14)
                                            : Colors.transparent,
                                      ),
                                      alignment: Alignment.topCenter,
                                      padding: const EdgeInsets.only(top: 5),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: _photoGrabbed
                                              ? TrimixColors.pink
                                              : Colors.black.withValues(alpha: 0.58),
                                          borderRadius: BorderRadius.circular(999),
                                        ),
                                        child: Text(
                                          _photoGrabbed
                                              ? '✥ Tomada ($_prodImgX%, $_prodImgY%)'
                                              : 'Mantén 2s para mover',
                                          style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w700),
                                        ),
                                      ),
                                    ),
                                  ),
                                ),

                              // Anillo de progreso circular durante la presión de 2 segundos
                              if (_holdRingPos != null)
                                Positioned(
                                  left: _holdRingPos!.dx - 28,
                                  top: _holdRingPos!.dy - 28,
                                  width: 56,
                                  height: 56,
                                  child: IgnorePointer(
                                    child: AnimatedBuilder(
                                      animation: _holdRingCtrl,
                                      builder: (_, __) => Container(
                                        decoration: BoxDecoration(
                                          color: Colors.black.withValues(alpha: 0.55),
                                          shape: BoxShape.circle,
                                        ),
                                        padding: const EdgeInsets.all(6),
                                        child: CircularProgressIndicator(
                                          value: _holdRingCtrl.value,
                                          strokeWidth: 4,
                                          color: TrimixColors.pink,
                                          backgroundColor: Colors.white24,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),

                              if (_previewLoading)
                                Container(
                                  color: Colors.black.withValues(alpha: 0.28),
                                  alignment: Alignment.center,
                                  child: const TrimixPulseLoader(label: '', size: 42),
                                ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
            ),
          ),

          // 2. Barra superior cristalina transparente: Alcance (3 Hist. / H1 / H2 / H3 / Post 1:1) + Aplicar / Descartar / Listo
          Positioned(
            top: padTop + 6,
            left: 10,
            right: 10,
            child: _glassPill(
              radius: 20,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: [
                              for (final sc in const [
                                ('stories_all', '3 Hist.'),
                                ('story_0', 'H1'),
                                ('story_1', 'H2'),
                                ('story_2', 'H3'),
                                ('feed', 'Post 1:1'),
                              ]) ...[
                                _darkPillChoice(
                                  label: sc.$2,
                                  selected: _scope == sc.$1,
                                  onTap: () {
                                    setState(() {
                                      _scope = sc.$1;
                                      _format = sc.$1 == 'feed' ? 'feed' : 'story';
                                      _loadScopeValuesIntoState();
                                    });
                                    _triggerPreview(immediate: true);
                                  },
                                ),
                                const SizedBox(width: 4),
                              ],
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      if (_dirty) ...[
                        TextButton(
                          style: TextButton.styleFrom(
                            foregroundColor: Colors.white70,
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            minimumSize: const Size(0, 30),
                          ),
                          onPressed: _discardAll,
                          child: const Text('Descartar', style: TextStyle(fontSize: 11)),
                        ),
                        FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: TrimixColors.pink,
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            minimumSize: const Size(0, 30),
                          ),
                          onPressed: () async {
                            await _persistNow();
                            await widget.onRefreshBrand();
                          },
                          child: const Text('Aplicar', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                        ),
                        const SizedBox(width: 4),
                      ],
                      FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: Colors.white,
                          foregroundColor: TrimixColors.ink,
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                          minimumSize: const Size(0, 30),
                        ),
                        onPressed: _closeAndSave,
                        child: const Text('Listo', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                      ),
                    ],
                  ),
                  if (_scope == 'stories_all' || _photoGrabbed) ...[
                    const SizedBox(height: 5),
                    Row(
                      children: [
                        if (_scope == 'stories_all') ...[
                          const Text('Ver slide:', style: TextStyle(color: Colors.white70, fontSize: 10.5, fontWeight: FontWeight.w600)),
                          const SizedBox(width: 6),
                          for (var si = 0; si < 3; si++) ...[
                            GestureDetector(
                              onTap: () {
                                setState(() {
                                  _previewSlideIndex = si;
                                  _syncLiveCopyControllers();
                                });
                                _triggerPreview(immediate: true);
                              },
                              child: Container(
                                width: 22,
                                height: 22,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: _previewSlideIndex == si ? Colors.white : Colors.white.withValues(alpha: 0.16),
                                  shape: BoxShape.circle,
                                ),
                                child: Text(
                                  '${si + 1}',
                                  style: TextStyle(
                                    color: _previewSlideIndex == si ? TrimixColors.ink : Colors.white,
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 5),
                          ],
                        ],
                        const Spacer(),
                        if (_photoGrabbed)
                          FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: TrimixColors.ok,
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              minimumSize: const Size(0, 26),
                            ),
                            onPressed: () {
                              setState(() {
                                _photoGrabbed = false;
                                _draggingNow = false;
                                _recordCurrentScopeOverride();
                              });
                              _triggerPreview(immediate: true);
                            },
                            child: const Text('✓ Fijar foto', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                          ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ),

          // 3. Panel flotante semitransparente de herramienta activa + Barra flotante estilo GitHub Mobile
          Positioned(
            left: 0,
            right: 0,
            bottom: (padBottom > 0 ? padBottom * 0.55 : 10.0) + 6,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                _buildFloatingDrawer(),
                if (_activeTool.isNotEmpty) const SizedBox(height: 10),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  child: _glassPill(
                    radius: 26,
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    child: Row(
                      children: [
                        _dockButton('photo', CupertinoIcons.photo, 'Foto'),
                        _dockButton('text', CupertinoIcons.textformat_size, 'Textos'),
                        _dockButton('colors', CupertinoIcons.color_filter, 'Colores'),
                        _dockButton('logo', CupertinoIcons.sparkles, 'Logo'),
                        _dockButton('template', CupertinoIcons.square_grid_2x2, 'Plantilla'),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
