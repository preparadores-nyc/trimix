import 'dart:async';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';
import 'fullscreen_flyer_editor.dart';

class StepStyleView extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? activeBrand;
  final List<Map<String, dynamic>> templates;
  final List<Map<String, dynamic>> templateCategories;
  final List<Map<String, dynamic>> reelStyles;
  final Map<String, dynamic>? sharedCopyDraft;
  final bool sharedCopyDirty;
  final Map<String, dynamic>? workingCalendarDay;
  final void Function(Map<String, dynamic>? draft, bool dirty)? onCopyDraftChanged;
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
    this.sharedCopyDraft,
    this.sharedCopyDirty = false,
    this.workingCalendarDay,
    this.onCopyDraftChanged,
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
  bool _flyerUseCustomGrad = false;
  String _flyerGrad1 = '#1e1b4b';
  String _flyerGrad2 = '#ec4899';

  int _prodImgX = 50;
  int _prodImgY = 24;
  int _prodImgSizePct = 36;
  String _prodImgFrameMode = 'framed';
  String _prodImgWrapMode = 'tight';
  int _prodImgBorderWidth = 6;
  int _prodImgBorderRadius = 20;
  String _prodImgBorderColor = '#ffffff';
  bool _dragPhotoMode = false;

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
  bool _reelUseCustomGrad = false;
  String _reelGrad1 = '#130829';
  String _reelGrad2 = '#ec4899';

  static const List<Map<String, dynamic>> _gradColorChoices = [
    {'hex': '#1e1b4b', 'color': Color(0xFF1E1B4B)},
    {'hex': '#0f172a', 'color': Color(0xFF0F172A)},
    {'hex': '#ec4899', 'color': Color(0xFFEC4899)},
    {'hex': '#8b5cf6', 'color': Color(0xFF8B5CF6)},
    {'hex': '#2563eb', 'color': Color(0xFF2563EB)},
    {'hex': '#06b6d4', 'color': Color(0xFF06B6D4)},
    {'hex': '#10b981', 'color': Color(0xFF10B981)},
    {'hex': '#f59e0b', 'color': Color(0xFFF59E0B)},
    {'hex': '#e11d48', 'color': Color(0xFFE11D48)},
    {'hex': '#f97316', 'color': Color(0xFFF97316)},
  ];

  static const List<Map<String, dynamic>> _borderColorChoices = [
    {'hex': '#ffffff', 'label': 'Blanco', 'color': Color(0xFFFFFFFF)},
    {'hex': '#0f172a', 'label': 'Negro', 'color': Color(0xFF0F172A)},
    {'hex': '#ec4899', 'label': 'Rosa', 'color': Color(0xFFEC4899)},
    {'hex': '#f59e0b', 'label': 'Dorado', 'color': Color(0xFFF59E0B)},
    {'hex': '#8b5cf6', 'label': 'Violeta', 'color': Color(0xFF8B5CF6)},
  ];

  // Vista previa en tiempo real dentro de la pestaña de Diseño
  String _liveFormat = 'story';
  int _liveSeedSalt = 0;
  int _livePreviewRev = 1;
  String _livePreviewUrl = '';
  bool _livePreviewLoading = false;
  Timer? _livePreviewDebounce;

  bool _busy = false;
  bool _dirty = false;
  String _msg = '';
  String _loadedBrandId = '';
  Map<String, dynamic>? _savedBrandSnapshot;
  Timer? _tplWaitTimer;

  // Ver y editar textos antes de generar + Descripción para redes (colapsables en Diseño)
  bool _copyLoading = false;
  bool _copyDirty = false;
  String _copyTab = 'story1';
  String _copyStatus = '';
  int _copyRevision = 0;
  Map<String, dynamic>? _copyDraft;
  String _selectedTone = 'moderno';
  String _selectedCopyTplId = '';
  List<Map<String, dynamic>> _copyTemplates = [];
  final _captionCtrl = TextEditingController();

  static const List<Map<String, String>> _toneOptions = [
    {'id': 'moderno', 'label': 'Moderno y Fresco'},
    {'id': 'atrevido', 'label': 'Atrevido y Disruptivo'},
    {'id': 'corporativo', 'label': 'Corporativo y Ejecutivo'},
    {'id': 'clasico', 'label': 'Clásico y Confiable'},
    {'id': 'cercano', 'label': 'Cercano y Humano'},
    {'id': 'urgente', 'label': 'Directo / Oferta Urgente'},
    {'id': 'elegante', 'label': 'Elegante / Premium'},
  ];

  Map<String, dynamic> _deepCloneMap(Map raw) {
    final out = <String, dynamic>{};
    raw.forEach((k, v) {
      if (v is Map) {
        out[k.toString()] = _deepCloneMap(v);
      } else if (v is List) {
        out[k.toString()] = v.map((item) => item is Map ? _deepCloneMap(item) : item).toList();
      } else {
        out[k.toString()] = v;
      }
    });
    return out;
  }

  void _notifyCopyChanged() {
    widget.onCopyDraftChanged?.call(_copyDraft, _copyDirty);
  }

  Future<void> _loadCopyTemplates() async {
    try {
      final res = await widget.api.listCopyTemplates();
      final list = ((res['templates'] as List<dynamic>?) ?? [])
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
      if (!mounted) return;
      setState(() {
        _copyTemplates = list;
        if (!_copyTemplates.any((t) => t['id'].toString() == _selectedCopyTplId)) {
          _selectedCopyTplId = '';
        }
      });
    } catch (_) {}
  }

  Future<void> _loadCopyDraft({bool resetDirty = true}) async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _copyLoading = true;
      _copyStatus = 'Cargando textos y descripción para redes...';
    });
    try {
      final rawCnt = (b['dailyStoriesProductCount'] is num) ? (b['dailyStoriesProductCount'] as num).round() : 1;
      final res = await widget.api.previewBatchCopy(
        brandId: b['id'].toString(),
        dailyStoriesProductCount: rawCnt.clamp(1, 20),
      );
      await _loadCopyTemplates();
      final raw = res['draft'];
      if (raw is Map && mounted) {
        final normalized = _deepCloneMap(raw);
        final prodName = (normalized['featuredProduct']?['name'] ?? 'tu tema actual').toString();
        final stCount = (normalized['stories'] is List) ? (normalized['stories'] as List).length : 3;
        setState(() {
          _copyDraft = normalized;
          if (resetDirty) _copyDirty = false;
          _copyRevision += 1;
          _captionCtrl.text = (normalized['caption'] ?? '').toString();
          _copyStatus = 'Textos cargados ($stCount Historias + Post + Reel) para "$prodName".';
        });
        _notifyCopyChanged();
      }
    } catch (e) {
      if (mounted) setState(() => _copyStatus = 'No se pudieron cargar los textos: $e');
    } finally {
      if (mounted) setState(() => _copyLoading = false);
    }
  }

  Future<void> _applyToneSuggestedFill() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _copyLoading = true;
      _copyStatus = 'Generando llenado sugerido en tono "$_selectedTone"...';
    });
    try {
      final rawCnt = (b['dailyStoriesProductCount'] is num) ? (b['dailyStoriesProductCount'] as num).round() : 1;
      final res = await widget.api.suggestBatchCopy(
        brandId: b['id'].toString(),
        tone: _selectedTone,
        dailyStoriesProductCount: rawCnt.clamp(1, 20),
      );
      final raw = res['draft'];
      if (raw is Map && mounted) {
        final normalized = _deepCloneMap(raw);
        setState(() {
          _copyDraft = normalized;
          _copyDirty = true;
          _dirty = true;
          _copyRevision += 1;
          _captionCtrl.text = (normalized['caption'] ?? '').toString();
          _copyStatus = 'Llenado sugerido aplicado en tono "$_selectedTone".';
        });
        _notifyCopyChanged();
      }
    } catch (e) {
      if (mounted) setState(() => _copyStatus = 'Error aplicando tono: $e');
    } finally {
      if (mounted) setState(() => _copyLoading = false);
    }
  }

  Future<void> _saveCurrentCopyAsTemplate() async {
    if (_copyDraft == null) await _loadCopyDraft(resetDirty: false);
    if (_copyDraft == null || !mounted) return;
    final b = widget.activeBrand;
    final existingMatch = _copyTemplates.where((t) => t['id'].toString() == _selectedCopyTplId).toList();
    final selectedName = existingMatch.isNotEmpty ? (existingMatch.first['name'] ?? '').toString() : '';
    final nameCtrl = TextEditingController(
      text: selectedName.isNotEmpty ? selectedName : '${(b?['name'] ?? 'Mi plantilla').toString()} · $_selectedTone',
    );
    bool overwriteSelected = existingMatch.isNotEmpty;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx2, setDlg) => AlertDialog(
          title: const Text('Guardar plantilla de textos'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: nameCtrl,
                autofocus: true,
                decoration: const InputDecoration(labelText: 'Nombre de la plantilla'),
              ),
              if (existingMatch.isNotEmpty)
                CheckboxListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  title: Text('Sobreescribir "$selectedName"', style: const TextStyle(fontSize: 13)),
                  value: overwriteSelected,
                  onChanged: (v) => setDlg(() => overwriteSelected = v == true),
                ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(overwriteSelected ? 'Sobreescribir' : 'Guardar')),
          ],
        ),
      ),
    );
    if (ok != true || nameCtrl.text.trim().isEmpty) return;
    try {
      final res = await widget.api.saveCopyTemplate(
        name: nameCtrl.text.trim(),
        tone: _selectedTone,
        sourceBrandName: (b?['name'] ?? '').toString(),
        overwriteId: overwriteSelected ? _selectedCopyTplId : '',
        copy: _copyDraft!,
      );
      await _loadCopyTemplates();
      final savedId = (res['template']?['id'] ?? '').toString();
      if (mounted) {
        setState(() {
          if (savedId.isNotEmpty) _selectedCopyTplId = savedId;
          _copyStatus = 'Plantilla "${nameCtrl.text.trim()}" guardada en tu cuenta.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _copyStatus = e.toString());
    }
  }

  void _invokeSelectedCopyTemplate() {
    if (_selectedCopyTplId.isEmpty) return;
    final match = _copyTemplates.where((t) => t['id'].toString() == _selectedCopyTplId).toList();
    if (match.isEmpty) return;
    final tpl = match.first;
    final tplCopy = tpl['copy'];
    if (tplCopy is! Map) return;
    final cloned = _deepCloneMap(tplCopy);
    setState(() {
      _copyDraft = {
        ...(_copyDraft ?? {}),
        if (cloned['stories'] != null) 'stories': cloned['stories'],
        if (cloned['feed'] != null) 'feed': cloned['feed'],
        if (cloned['reel'] != null) 'reel': cloned['reel'],
        if (cloned['caption'] != null) 'caption': cloned['caption'],
      };
      _captionCtrl.text = (_copyDraft?['caption'] ?? '').toString();
      _copyDirty = true;
      _dirty = true;
      _copyRevision += 1;
      _copyStatus = 'Plantilla "${tpl['name']}" aplicada a esta página.';
    });
    _notifyCopyChanged();
  }

  Map<String, dynamic>? _activeFlyerSlot() {
    final draft = _copyDraft;
    if (draft == null) return null;
    if (_copyTab == 'feed' && draft['feed'] is Map<String, dynamic>) return draft['feed'] as Map<String, dynamic>;
    final stories = (draft['stories'] as List<dynamic>?) ?? [];
    if (_copyTab.startsWith('story')) {
      final idx = (int.tryParse(_copyTab.replaceFirst('story', '')) ?? 1) - 1;
      if (idx >= 0 && idx < stories.length && stories[idx] is Map<String, dynamic>) {
        return stories[idx] as Map<String, dynamic>;
      }
    }
    return stories.isNotEmpty && stories.first is Map<String, dynamic> ? stories.first as Map<String, dynamic> : null;
  }

  void _copySlotTextsInto(Map<String, dynamic> src, Map<String, dynamic> dst) {
    dst['tag'] = (src['tag'] ?? '').toString();
    dst['headline'] = (src['headline'] ?? '').toString();
    dst['accent'] = (src['accent'] ?? '').toString();
    dst['detailDescription'] = (src['detailDescription'] ?? '').toString();
    dst['ctaLabel'] = (src['ctaLabel'] ?? '').toString();
    final srcCards = (src['cards'] as List<dynamic>?) ?? [];
    dst['cards'] = srcCards
        .whereType<Map>()
        .map((c) => <String, dynamic>{'title': (c['title'] ?? '').toString(), 'desc': (c['desc'] ?? '').toString()})
        .toList();
  }

  void _syncToAllStories() {
    final src = _activeFlyerSlot();
    final draft = _copyDraft;
    if (src == null || draft == null) return;
    final stories = (draft['stories'] as List<dynamic>?) ?? [];
    for (final st in stories) {
      if (st is Map<String, dynamic>) _copySlotTextsInto(src, st);
    }
    setState(() {
      _copyDirty = true;
      _dirty = true;
      _copyRevision += 1;
      _copyStatus = 'Mismos textos aplicados a las ${stories.length} Historias.';
    });
    _notifyCopyChanged();
  }

  void _syncToAllFiles() {
    final src = _activeFlyerSlot();
    final draft = _copyDraft;
    if (src == null || draft == null) return;
    final stories = (draft['stories'] as List<dynamic>?) ?? [];
    for (final st in stories) {
      if (st is Map<String, dynamic>) _copySlotTextsInto(src, st);
    }
    if (draft['feed'] is Map<String, dynamic>) _copySlotTextsInto(src, draft['feed'] as Map<String, dynamic>);
    setState(() {
      _copyDirty = true;
      _dirty = true;
      _copyRevision += 1;
      _copyStatus = 'Mismos textos aplicados a todos los archivos.';
    });
    _notifyCopyChanged();
  }

  void _propagateFieldToAllFlyers({String field = '', int? cardIndex, String cardField = '', required String value}) {
    final draft = _copyDraft;
    if (draft == null) return;
    final stories = (draft['stories'] as List<dynamic>?) ?? [];
    final targets = <Map<String, dynamic>>[
      ...stories.whereType<Map<String, dynamic>>(),
      if (draft['feed'] is Map<String, dynamic>) draft['feed'] as Map<String, dynamic>,
    ];
    for (final t in targets) {
      if (cardIndex != null && cardField.isNotEmpty) {
        final cards = (t['cards'] is List) ? List<dynamic>.from(t['cards'] as List) : <dynamic>[];
        while (cards.length <= cardIndex) {
          cards.add(<String, dynamic>{'title': '', 'desc': ''});
        }
        if (cards[cardIndex] is Map<String, dynamic>) {
          (cards[cardIndex] as Map<String, dynamic>)[cardField] = value;
        }
        t['cards'] = cards;
      } else if (field.isNotEmpty) {
        t[field] = value;
      }
    }
    HapticFeedback.lightImpact();
    setState(() {
      _copyDirty = true;
      _dirty = true;
      _copyStatus = 'Campo aplicado a los demás flyers (${targets.length} piezas).';
    });
    _notifyCopyChanged();
  }

  Future<void> _resetStyleTab() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.resetBrandTab(b['id'].toString(), 'style');
      await widget.onRefresh();
      if (mounted) {
        _copyDraft = null;
        _copyDirty = false;
        _captionCtrl.clear();
        _notifyCopyChanged();
        _sync(widget.activeBrand);
        setState(() {
          _dirty = false;
          _msg = 'Pestaña Diseño reestablecida a valores de fábrica.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _discardStyleChanges() async {
    final snap = _savedBrandSnapshot;
    final b = widget.activeBrand;
    if (snap == null || b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'storyTemplateId': snap['storyTemplateId'],
        'feedTemplateId': snap['feedTemplateId'],
        'templateRotation': snap['templateRotation'],
        'flyerStyleConfig': snap['flyerStyleConfig'],
        'reelConfig': snap['reelConfig'],
      });
      await widget.onRefresh();
      if (mounted) {
        _sync(widget.activeBrand);
        setState(() {
          _dirty = false;
          _msg = 'Cambios descartados en Diseño.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _applyAllStyleChanges() async {
    final b = widget.activeBrand;
    final day = widget.workingCalendarDay;
    setState(() => _busy = true);
    try {
      if (day != null && b != null) {
        final dateKey = (day['dateKey'] ?? '').toString();
        final dayOffset = (day['dayOffset'] is num) ? (day['dayOffset'] as num).round() : 0;
        final existingPlans = (b['calendarConfig']?['dayPlans'] as Map<String, dynamic>?) ?? {};
        final basePlan = existingPlans[dateKey] is Map
            ? Map<String, dynamic>.from(existingPlans[dateKey] as Map)
            : <String, dynamic>{};
        basePlan['storyTemplateId'] = _activeTplId;
        basePlan['feedTemplateId'] = _activeTplId;
        basePlan['reelStyle'] = _reelStyle;
        basePlan['flyerStyleOverrides'] = {
          'logoVariant': _logoVariant,
          'logoScale': double.parse(_logoScale.toStringAsFixed(2)),
          'fontScale': double.parse(_fontScale.toStringAsFixed(2)),
          'colorMode': _colorVarMode,
          'colorFreq': _colorVarFreq,
          'colorFill': _colorVarFill,
        };
        if (_copyDirty && _copyDraft != null) {
          basePlan['copyDraft'] = _copyDraft;
        }
        await widget.api.saveCalendarDayPlan(
          b['id'].toString(),
          dateKey: dateKey,
          dayOffset: dayOffset,
          dayPlan: basePlan,
        );
        await widget.onRefresh();
        if (mounted) {
          setState(() {
            _dirty = false;
            _msg = '✓ Diseño guardado solo para ${day['label'] ?? dateKey}.';
          });
        }
      } else {
        await _saveFlyerStyleConfig(refreshPreview: false);
        await _saveReelConfig();
        if (mounted) {
          _savedBrandSnapshot = widget.activeBrand != null ? _deepCloneMap(widget.activeBrand!) : null;
          setState(() {
            _dirty = false;
            _msg = '✓ Cambios aplicados en Diseño (Modo General).';
          });
        }
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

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
    } else if (oldWidget.workingCalendarDay?['dateKey'] != widget.workingCalendarDay?['dateKey']) {
      _scheduleLivePreviewUpdate(immediate: true);
    } else if (_livePreviewUrl.isEmpty && widget.activeBrand != null) {
      _scheduleLivePreviewUpdate(immediate: true);
    }
  }

  void _sync(Map<String, dynamic>? b) {
    if (b == null) return;
    _loadedBrandId = (b['id'] ?? '').toString();
    _savedBrandSnapshot = _deepCloneMap(b);
    _dirty = false;
    _copyDraft = widget.sharedCopyDraft != null ? _deepCloneMap(widget.sharedCopyDraft!) : null;
    _copyDirty = widget.sharedCopyDirty;
    _captionCtrl.text = (_copyDraft?['caption'] ?? '').toString();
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
    final rawFlyerFill = (cv['fillMode'] ?? 'gradient').toString();
    _colorVarFill = rawFlyerFill == 'solid'
        ? 'solid'
        : (rawFlyerFill == 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
    _colorApplyReel = cv['applyToReel'] != false;
    final fg = ((cv['gradientColors'] as List<dynamic>?) ?? []).map((e) => e.toString()).where((s) => s.startsWith('#')).toList();
    _flyerUseCustomGrad = fg.length >= 2;
    if (fg.isNotEmpty) _flyerGrad1 = fg[0];
    if (fg.length >= 2) _flyerGrad2 = fg[1];

    final pic = (fsc['productImageConfig'] as Map<String, dynamic>?) ?? {};
    _prodImgX = ((pic['posX'] is num) ? (pic['posX'] as num).round() : 50).clamp(8, 92);
    _prodImgY = ((pic['posY'] is num) ? (pic['posY'] as num).round() : 24).clamp(10, 88);
    _prodImgSizePct = ((pic['sizePct'] is num) ? (pic['sizePct'] as num).round() : 36).clamp(16, 72);
    final rawFm = (pic['frameMode'] ?? '').toString();
    _prodImgFrameMode = const ['framed', 'feathered', 'none'].contains(rawFm) ? rawFm : 'framed';
    _prodImgWrapMode = (pic['wrapMode'] ?? '').toString() == 'front' ? 'front' : 'tight';
    _prodImgBorderWidth = ((pic['borderWidth'] is num) ? (pic['borderWidth'] as num).round() : 6).clamp(0, 24);
    _prodImgBorderRadius = ((pic['borderRadius'] is num) ? (pic['borderRadius'] as num).round() : 20).clamp(0, 50);
    final rawBc = (pic['borderColor'] ?? '#ffffff').toString();
    _prodImgBorderColor = rawBc.startsWith('#') ? rawBc : '#ffffff';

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
    final rawReelFill = (rcv['fillMode'] ?? 'gradient').toString();
    _reelColorFill = rawReelFill == 'solid'
        ? 'solid'
        : (rawReelFill == 'gradient_transparent' ? 'gradient_transparent' : 'gradient');
    final rg = ((rcv['gradientColors'] as List<dynamic>?) ?? []).map((e) => e.toString()).where((s) => s.startsWith('#')).toList();
    _reelUseCustomGrad = rg.length >= 2;
    if (rg.isNotEmpty) _reelGrad1 = rg[0];
    if (rg.length >= 2) _reelGrad2 = rg[1];

    _scheduleLivePreviewUpdate(immediate: true);
  }

  @override
  void dispose() {
    _tplWaitTimer?.cancel();
    _livePreviewDebounce?.cancel();
    _reelPromptCtrl.dispose();
    _customTplNameCtrl.dispose();
    _captionCtrl.dispose();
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

  List<String> get _resolvedFlyerGradColors {
    if (_colorVarFill != 'gradient' || !_flyerUseCustomGrad) return const [];
    final c2 = _flyerGrad1.toLowerCase() == _flyerGrad2.toLowerCase() ? '#06b6d4' : _flyerGrad2;
    return [_flyerGrad1, c2];
  }

  List<String> get _resolvedReelGradColors {
    if (_reelColorFill != 'gradient' || !_reelUseCustomGrad) return const [];
    final c2 = _reelGrad1.toLowerCase() == _reelGrad2.toLowerCase() ? '#06b6d4' : _reelGrad2;
    return [_reelGrad1, c2];
  }

  Map<String, dynamic>? get _activePhotoProduct {
    final prods = (widget.activeBrand?['products'] as List<dynamic>?) ?? [];
    for (final item in prods) {
      if (item is Map && (item['imageUrl'] ?? '').toString().isNotEmpty) {
        return Map<String, dynamic>.from(item);
      }
    }
    return null;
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
        gradientColors: _resolvedFlyerGradColors,
        seedSalt: _liveSeedSalt,
        prodImgX: _prodImgX,
        prodImgY: _prodImgY,
        prodImgSizePct: _prodImgSizePct,
        prodImgFrameMode: _prodImgFrameMode,
        prodImgWrapMode: _prodImgWrapMode,
        prodImgBorderWidth: _prodImgBorderWidth,
        prodImgBorderRadius: _prodImgBorderRadius,
        prodImgBorderColor: _prodImgBorderColor,
        dayOffset: widget.workingCalendarDay?['dayOffset'] is num
            ? (widget.workingCalendarDay!['dayOffset'] as num).round()
            : null,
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
    if (mounted && !_dirty) setState(() => _dirty = true);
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
            'gradientColors': _resolvedFlyerGradColors,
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
    _dirty = true;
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
            'gradientColors': _resolvedReelGradColors,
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

  Future<void> _openFullLivePreview() async {
    final b = widget.activeBrand;
    if (b == null) return;
    final res = await Navigator.of(context).push<FullscreenFlyerEditorResult>(
      MaterialPageRoute<FullscreenFlyerEditorResult>(
        fullscreenDialog: true,
        builder: (_) => FullscreenFlyerEditor(
          api: widget.api,
          activeBrand: b,
          templates: widget.templates,
          textSlots: _activeTemplateTextSlots,
          initialFormat: _liveFormat,
          initialTemplateId: _activeTplId,
          logoVariant: _logoVariant,
          logoScale: _logoScale,
          fontScale: _fontScale,
          textSizes: _textSizes,
          colorMode: _colorVarMode,
          colorFreq: _colorVarFreq,
          colorFill: _colorVarFill,
          gradientColors: _resolvedFlyerGradColors,
          seedSalt: _liveSeedSalt,
          prodImgX: _prodImgX,
          prodImgY: _prodImgY,
          prodImgSizePct: _prodImgSizePct,
          prodImgFrameMode: _prodImgFrameMode,
          prodImgWrapMode: _prodImgWrapMode,
          prodImgBorderWidth: _prodImgBorderWidth,
          prodImgBorderRadius: _prodImgBorderRadius,
          prodImgBorderColor: _prodImgBorderColor,
          initialCopyDraft: _copyDraft,
          onRefreshBrand: widget.onRefresh,
        ),
      ),
    );
    if (res != null && mounted) {
      setState(() {
        _liveFormat = res.format;
        _logoVariant = res.logoVariant;
        _logoScale = res.logoScale;
        _fontScale = res.fontScale;
        _textSizes = Map<String, double>.from(res.textSizes);
        _colorVarMode = res.colorMode;
        _colorVarFreq = res.colorFreq;
        _colorVarFill = res.colorFill;
        _liveSeedSalt = res.seedSalt;
        _prodImgX = res.prodImgX;
        _prodImgY = res.prodImgY;
        _prodImgSizePct = res.prodImgSizePct;
        _prodImgFrameMode = res.prodImgFrameMode;
        _prodImgWrapMode = res.prodImgWrapMode;
        _prodImgBorderWidth = res.prodImgBorderWidth;
        _prodImgBorderRadius = res.prodImgBorderRadius;
        _prodImgBorderColor = res.prodImgBorderColor;
        if (res.updatedCopyDraft != null) {
          _copyDraft = _deepCloneMap(res.updatedCopyDraft!);
          if (res.copyDraftEdited) {
            _copyDirty = true;
            _captionCtrl.text = (_copyDraft?['caption'] ?? '').toString();
          }
          _copyRevision += 1;
        }
      });
      _notifyCopyChanged();
      _scheduleLivePreviewUpdate(immediate: true, overrideTplId: res.templateId);
    }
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
            child: Builder(
              builder: (_) {
                final boxW = isStory ? 226.0 : 264.0;
                final boxH = isStory ? 402.0 : 264.0;
                final hasPhoto = _activePhotoProduct != null;
                final overlayW = (boxW * _prodImgSizePct / 100.0).clamp(36.0, boxW * 0.78);
                final overlayH = (isStory ? (overlayW).clamp(36.0, boxH * 0.48) : overlayW);
                final overlayLeft = (boxW * _prodImgX / 100.0) - (overlayW / 2);
                final overlayTop = (boxH * _prodImgY / 100.0) - (overlayH / 2);
                return GestureDetector(
                  onTap: _dragPhotoMode ? null : _openFullLivePreview,
                  onPanUpdate: (_dragPhotoMode && hasPhoto)
                      ? (details) {
                          final nx = ((details.localPosition.dx / boxW) * 100).round().clamp(8, 92);
                          final ny = ((details.localPosition.dy / boxH) * 100).round().clamp(10, 88);
                          setState(() {
                            _prodImgX = nx;
                            _prodImgY = ny;
                          });
                        }
                      : null,
                  onPanEnd: (_dragPhotoMode && hasPhoto) ? (_) => _saveFlyerStyleConfig() : null,
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 240),
                    curve: Curves.easeOutCubic,
                    width: boxW,
                    height: boxH,
                    decoration: BoxDecoration(
                      color: const Color(0xFF0F172A),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: (_dragPhotoMode && hasPhoto) ? TrimixColors.pink : TrimixColors.border,
                        width: (_dragPhotoMode && hasPhoto) ? 2 : 1,
                      ),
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
                        if (_dragPhotoMode && hasPhoto)
                          Positioned(
                            left: overlayLeft,
                            top: overlayTop,
                            width: overlayW,
                            height: overlayH,
                            child: IgnorePointer(
                              child: Container(
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: TrimixColors.pink, width: 2),
                                  color: TrimixColors.pink.withValues(alpha: 0.14),
                                ),
                                alignment: Alignment.topCenter,
                                padding: const EdgeInsets.only(top: 4),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: TrimixColors.pink,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    'X:$_prodImgX% Y:$_prodImgY%',
                                    style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w700),
                                  ),
                                ),
                              ),
                            ),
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
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(_dragPhotoMode ? CupertinoIcons.move : CupertinoIcons.fullscreen, size: 12, color: Colors.white),
                                const SizedBox(width: 4),
                                Text(_dragPhotoMode ? 'Arrastra' : 'Editar pantalla completa', style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w600)),
                              ],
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
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (_activePhotoProduct != null)
                FilledButton.tonalIcon(
                  style: FilledButton.styleFrom(
                    backgroundColor: _dragPhotoMode ? TrimixColors.pink : null,
                    foregroundColor: _dragPhotoMode ? Colors.white : null,
                  ),
                  onPressed: () => setState(() => _dragPhotoMode = !_dragPhotoMode),
                  icon: const Icon(CupertinoIcons.move, size: 14),
                  label: Text(_dragPhotoMode ? 'Listo mover' : 'Mover foto', style: const TextStyle(fontSize: 11.5)),
                ),
              if (_colorVarMode == 'random')
                FilledButton.tonalIcon(
                  onPressed: () {
                    setState(() => _liveSeedSalt += 1);
                    _scheduleLivePreviewUpdate(immediate: true);
                  },
                  icon: const Icon(CupertinoIcons.sparkles, size: 15),
                  label: const Text('Otra paleta', style: TextStyle(fontSize: 11.5)),
                ),
              TextButton.icon(
                onPressed: () {
                  final b = widget.activeBrand;
                  final url = widget.api.buildTemplatePreviewUrl(_activeTplId, (b?['id'] ?? '').toString(), format: _liveFormat);
                  launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
                },
                icon: const Icon(CupertinoIcons.arrow_up_right_square, size: 14),
                label: const Text('Web', style: TextStyle(fontSize: 11.5)),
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
    final flyerFillLabel = _colorVarFill == 'solid'
        ? 'Color fijo'
        : (_colorVarFill == 'gradient_transparent' ? 'Color → transparente' : 'Color → color');
    final flyerColorBadge = _colorVarMode == 'random'
        ? '48 paletas (${_colorVarFreq == 'daily' ? '1/día' : 'c/pieza'}) · $flyerFillLabel'
        : 'Original · $flyerFillLabel';
    final reelFillLabel = _reelColorFill == 'solid'
        ? 'Color fijo'
        : (_reelColorFill == 'gradient_transparent' ? 'Color → transparente' : 'Color → color');
    final reelColorBadge = _reelColorMode == 'random'
        ? '48 paletas (${_reelColorFreq == 'daily' ? '1/día' : 'c/Reel'}) · $reelFillLabel'
        : 'Original · $reelFillLabel';

    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 36),
      children: [
        TrimixSectionHeader(
          kicker: 'Paso 4 de 5',
          title: 'Diseña tu flyer y Video Reel',
          subtitle: 'Elige tu plantilla y toca la vista previa para abrir el editor completo con barra cristalina transparente.',
          trailing: TrimixResetTabButton(
            tabLabel: 'Diseño',
            busy: _busy,
            onConfirmedReset: _resetStyleTab,
          ),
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
                  DropdownMenuItem(value: 'gradient', child: Text('Degradado: color a otro color (aleatorio)')),
                  DropdownMenuItem(value: 'gradient_transparent', child: Text('Degradado: color a transparente (aleatorio)')),
                  DropdownMenuItem(value: 'solid', child: Text('Color fijo uniforme (fondo sólido)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _colorVarFill = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
              if (_colorVarFill == 'gradient') ...[
                const SizedBox(height: 8),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  activeTrackColor: TrimixColors.pink,
                  title: const Text('Elegir mis 2 colores de degradado', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                  subtitle: const Text('Garantiza degradado de al menos 2 colores distintos.', style: TextStyle(fontSize: 11, color: TrimixColors.muted)),
                  value: _flyerUseCustomGrad,
                  onChanged: (v) {
                    setState(() => _flyerUseCustomGrad = v);
                    _saveFlyerStyleConfig();
                  },
                ),
                if (_flyerUseCustomGrad) ...[
                  const Text('Color 1 del degradado:', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final c in _gradColorChoices)
                        GestureDetector(
                          onTap: () {
                            setState(() => _flyerGrad1 = c['hex'] as String);
                            _saveFlyerStyleConfig();
                          },
                          child: Container(
                            width: 28,
                            height: 28,
                            decoration: BoxDecoration(
                              color: c['color'] as Color,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: _flyerGrad1 == c['hex'] ? TrimixColors.ink : Colors.white,
                                width: _flyerGrad1 == c['hex'] ? 2.5 : 1.5,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  const Text('Color 2 del degradado (distinto al Color 1):', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final c in _gradColorChoices)
                        if (c['hex'] != _flyerGrad1)
                          GestureDetector(
                            onTap: () {
                              setState(() => _flyerGrad2 = c['hex'] as String);
                              _saveFlyerStyleConfig();
                            },
                            child: Container(
                              width: 28,
                              height: 28,
                              decoration: BoxDecoration(
                                color: c['color'] as Color,
                                shape: BoxShape.circle,
                                border: Border.all(
                                  color: _flyerGrad2 == c['hex'] ? TrimixColors.ink : Colors.white,
                                  width: _flyerGrad2 == c['hex'] ? 2.5 : 1.5,
                                ),
                              ),
                            ),
                          ),
                    ],
                  ),
                ],
              ],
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

        // OPCIONAL 3 (COLAPSADO): FOTO DE PRODUCTO (POSICIÓN MANUAL + REFLOW AUTOMÁTICO + MARCO / DIFUMINADO / QUITAR)
        TrimixCollapsibleCard(
          title: 'Foto de producto en el flyer (ajuste manual)',
          badge: _activePhotoProduct != null
              ? 'X:$_prodImgX% Y:$_prodImgY% · ${_prodImgFrameMode == 'feathered' ? 'Difuminado' : (_prodImgFrameMode == 'none' ? 'Sin marco' : 'Marco ${_prodImgBorderWidth}px')}'
              : 'Mover, marco y biblioteca · Opcional',
          icon: CupertinoIcons.photo_on_rectangle,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 8),
              const Text(
                'Ajusta la posición y tamaño manualmente o toca "Mover foto" arriba para arrastrarla con tu dedo. Los textos y gráficas de la plantilla se adaptan automáticamente para nunca quedar tapados.',
                style: TextStyle(fontSize: 12, color: TrimixColors.muted, height: 1.38),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  FilledButton.tonalIcon(
                    onPressed: () async {
                      final b = widget.activeBrand;
                      if (b == null) return;
                      final prods = (b['products'] as List<dynamic>?) ?? [];
                      final target = _activePhotoProduct ?? (prods.isNotEmpty ? Map<String, dynamic>.from(prods.first as Map) : null);
                      final chosen = await showTrimixMediaLibrarySheet(
                        context,
                        api: widget.api,
                        title: 'Biblioteca de Imágenes',
                        selectMode: target != null,
                      );
                      if (chosen != null && chosen.isNotEmpty && target != null) {
                        await widget.api.assignLibraryImageToProduct(b['id'].toString(), target['id'].toString(), chosen);
                        await widget.onRefresh();
                        _scheduleLivePreviewUpdate(immediate: true);
                      }
                    },
                    icon: const Icon(CupertinoIcons.folder_fill, size: 15),
                    label: const Text('Elegir de Biblioteca', style: TextStyle(fontSize: 12)),
                  ),
                  if (_activePhotoProduct != null)
                    TextButton.icon(
                      onPressed: _busy
                          ? null
                          : () async {
                              final b = widget.activeBrand;
                              final prod = _activePhotoProduct;
                              if (b == null || prod == null) return;
                              setState(() => _busy = true);
                              try {
                                await widget.api.deleteProductImage(b['id'].toString(), prod['id'].toString());
                                await widget.onRefresh();
                                setState(() {
                                  _dragPhotoMode = false;
                                  _msg = 'Imagen quitada del producto (sigue guardada en tu Biblioteca).';
                                });
                                _scheduleLivePreviewUpdate(immediate: true);
                              } finally {
                                if (mounted) setState(() => _busy = false);
                              }
                            },
                      icon: const Icon(CupertinoIcons.trash, size: 15, color: TrimixColors.danger),
                      label: const Text('Quitar foto del producto', style: TextStyle(fontSize: 12, color: TrimixColors.danger)),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Text('Posición horizontal (X): $_prodImgX%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
              Slider(
                value: _prodImgX.toDouble(),
                min: 8,
                max: 92,
                divisions: 42,
                activeColor: TrimixColors.pink,
                onChanged: (v) => setState(() => _prodImgX = v.round()),
                onChangeEnd: (_) => _saveFlyerStyleConfig(),
              ),
              Text('Posición vertical (Y): $_prodImgY%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
              Slider(
                value: _prodImgY.toDouble(),
                min: 10,
                max: 88,
                divisions: 39,
                activeColor: TrimixColors.pink,
                onChanged: (v) => setState(() => _prodImgY = v.round()),
                onChangeEnd: (_) => _saveFlyerStyleConfig(),
              ),
              Text('Tamaño de la imagen: $_prodImgSizePct%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
              Slider(
                value: _prodImgSizePct.toDouble(),
                min: 16,
                max: 72,
                divisions: 28,
                activeColor: TrimixColors.violet,
                onChanged: (v) => setState(() => _prodImgSizePct = v.round()),
                onChangeEnd: (_) => _saveFlyerStyleConfig(),
              ),
              const SizedBox(height: 6),
              DropdownButtonFormField<String>(
                initialValue: _prodImgFrameMode,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Marco de la imagen'),
                items: const [
                  DropdownMenuItem(value: 'framed', child: Text('Con marco (grosor ajustable)')),
                  DropdownMenuItem(value: 'feathered', child: Text('Sin marco (borde difuminado)')),
                  DropdownMenuItem(value: 'none', child: Text('Sin marco (eliminación completa)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _prodImgFrameMode = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _prodImgWrapMode,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Ajuste con el contenido'),
                items: const [
                  DropdownMenuItem(value: 'tight', child: Text('Ajuste estrecho (contenido pegado a la imagen)')),
                  DropdownMenuItem(value: 'front', child: Text('Al frente (delante de los elementos)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _prodImgWrapMode = v);
                    _saveFlyerStyleConfig();
                  }
                },
              ),
              if (_prodImgFrameMode == 'framed') ...[
                const SizedBox(height: 10),
                Text('Grosor del borde del marco: ${_prodImgBorderWidth}px', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                Slider(
                  value: _prodImgBorderWidth.toDouble(),
                  min: 0,
                  max: 24,
                  divisions: 24,
                  activeColor: TrimixColors.pink,
                  onChanged: (v) => setState(() => _prodImgBorderWidth = v.round()),
                  onChangeEnd: (_) => _saveFlyerStyleConfig(),
                ),
                const Text('Color del borde:', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 8,
                  children: [
                    for (final bc in _borderColorChoices)
                      ChoiceChip(
                        selected: _prodImgBorderColor == bc['hex'],
                        showCheckmark: false,
                        label: Text(bc['label'] as String, style: const TextStyle(fontSize: 11.5)),
                        onSelected: (_) {
                          setState(() => _prodImgBorderColor = bc['hex'] as String);
                          _saveFlyerStyleConfig();
                        },
                      ),
                  ],
                ),
              ],
              if (_prodImgFrameMode != 'feathered') ...[
                const SizedBox(height: 8),
                Text('Esquinas redondeadas: $_prodImgBorderRadius%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                Slider(
                  value: _prodImgBorderRadius.toDouble(),
                  min: 0,
                  max: 50,
                  divisions: 25,
                  activeColor: TrimixColors.violet,
                  onChanged: (v) => setState(() => _prodImgBorderRadius = v.round()),
                  onChangeEnd: (_) => _saveFlyerStyleConfig(),
                ),
              ],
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

        // OPCIONAL 6 (COLAPSADO): VER Y EDITAR TEXTOS ANTES DE GENERAR (MOVIDO A DISEÑO)
        TrimixCollapsibleCard(
          title: 'Ver y editar textos antes de generar',
          badge: _copyDirty ? 'Editado' : 'Plantillas · Tonos · 1-20 Hist.',
          badgeColor: _copyDirty ? TrimixColors.ok : TrimixColors.pinkDeep,
          icon: CupertinoIcons.pencil_ellipsis_rectangle,
          child: _buildCopyEditorBody(),
        ),

        // OPCIONAL 7 (COLAPSADO): DESCRIPCIÓN PARA REDES (MOVIDO A DISEÑO)
        TrimixCollapsibleCard(
          title: 'Descripción para redes',
          badge: _copyDirty ? 'Editada · Lista' : 'Instagram y Facebook · Opcional',
          badgeColor: _copyDirty ? TrimixColors.ok : TrimixColors.muted,
          icon: CupertinoIcons.text_bubble,
          child: _buildSocialCaptionBody(),
        ),

        // OPCIONAL 8 (COLAPSADO): PLANTILLAS GUARDADAS DE DISEÑO DE FLYER (NIVEL CUENTA)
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

        // VIDEO REEL — ESTILO PRINCIPAL + VIDEO PROPIO (≤ 10s) + OPCIONES AVANZADAS COLAPSADAS
        Text(
          widget.workingCalendarDay != null
              ? 'Customizar Reel de ${widget.workingCalendarDay!['label'] ?? widget.workingCalendarDay!['dateKey']}'
              : 'Estilo del Video Reel',
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: TrimixColors.ink),
        ),
        const SizedBox(height: 4),
        const Text(
          'Elige el estilo visual de tu Reel o reemplázalo con un video propio de hasta 10 segundos (se elimina del servidor tras publicarse).',
          style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
        ),
        const SizedBox(height: 10),
        Builder(builder: (_) {
          final dk = (widget.workingCalendarDay?['dateKey'] ?? '').toString();
          final customVid = dk.isNotEmpty
              ? widget.activeBrand?['calendarConfig']?['dayPlans']?[dk]?['customReelVideo']
              : widget.activeBrand?['reelConfig']?['customVideo'];
          final hasVid = customVid is Map && (customVid['fileName'] ?? '').toString().isNotEmpty;
          return Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: hasVid ? TrimixColors.ok.withValues(alpha: 0.08) : TrimixColors.surface,
              borderRadius: BorderRadius.circular(13),
              border: Border.all(color: hasVid ? TrimixColors.ok.withValues(alpha: 0.4) : TrimixColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  hasVid
                      ? 'Video propio activo: ${customVid['originalName'] ?? customVid['fileName']} (${customVid['durationSec'] ?? 10}s)'
                      : (dk.isNotEmpty
                          ? 'Subir video propio para el Reel de ${widget.workingCalendarDay!['label'] ?? dk} (máx. 10s)'
                          : 'Reemplazar Reel con tu propio video (máx. 10s)'),
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                ),
                const SizedBox(height: 3),
                const Text(
                  'Límite 10 segundos (MP4/MOV/WebM). Al publicarse se borra de nuestros servidores para ahorrar espacio.',
                  style: TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _busy
                            ? null
                            : () async {
                                final b = widget.activeBrand;
                                if (b == null) return;
                                final picked = await FilePicker.platform.pickFiles(
                                  type: FileType.custom,
                                  allowedExtensions: const ['mp4', 'mov', 'webm', 'm4v'],
                                  withData: true,
                                );
                                if (picked == null || picked.files.isEmpty || picked.files.first.bytes == null) return;
                                setState(() {
                                  _busy = true;
                                  _msg = 'Validando duración (≤ 10s) y subiendo video...';
                                });
                                try {
                                  await widget.api.uploadCustomReelVideo(
                                    brandId: b['id'].toString(),
                                    bytes: picked.files.first.bytes!,
                                    fileName: picked.files.first.name,
                                    dateKey: dk,
                                  );
                                  await widget.onRefresh();
                                  if (mounted) setState(() => _msg = '✓ Video Reel personalizado (≤ 10s) cargado.');
                                } catch (e) {
                                  if (mounted) setState(() => _msg = e.toString());
                                } finally {
                                  if (mounted) setState(() => _busy = false);
                                }
                              },
                        icon: const Icon(CupertinoIcons.videocam_fill, size: 15),
                        label: const Text('Subir video (≤ 10s)', style: TextStyle(fontSize: 12.2)),
                      ),
                    ),
                    if (hasVid) ...[
                      const SizedBox(width: 8),
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () async {
                                final b = widget.activeBrand;
                                if (b == null) return;
                                setState(() => _busy = true);
                                try {
                                  await widget.api.deleteCustomReelVideo(b['id'].toString(), dateKey: dk);
                                  await widget.onRefresh();
                                  if (mounted) setState(() => _msg = 'Video personalizado eliminado.');
                                } finally {
                                  if (mounted) setState(() => _busy = false);
                                }
                              },
                        child: const Text('Quitar', style: TextStyle(color: TrimixColors.danger, fontSize: 12.2)),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          );
        }),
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
                  DropdownMenuItem(value: 'gradient', child: Text('Degradado: color a otro color (aleatorio)')),
                  DropdownMenuItem(value: 'gradient_transparent', child: Text('Degradado: color a transparente (aleatorio)')),
                  DropdownMenuItem(value: 'solid', child: Text('Color fijo uniforme (fondo sólido)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _reelColorFill = v);
                    _saveReelConfig();
                  }
                },
              ),
              if (_reelColorFill == 'gradient') ...[
                const SizedBox(height: 8),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  activeTrackColor: TrimixColors.pink,
                  title: const Text('Elegir mis 2 colores de degradado del Reel', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                  value: _reelUseCustomGrad,
                  onChanged: (v) {
                    setState(() => _reelUseCustomGrad = v);
                    _saveReelConfig();
                  },
                ),
                if (_reelUseCustomGrad) ...[
                  const Text('Color 1 del Reel:', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final c in _gradColorChoices)
                        GestureDetector(
                          onTap: () {
                            setState(() => _reelGrad1 = c['hex'] as String);
                            _saveReelConfig();
                          },
                          child: Container(
                            width: 28,
                            height: 28,
                            decoration: BoxDecoration(
                              color: c['color'] as Color,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: _reelGrad1 == c['hex'] ? TrimixColors.ink : Colors.white,
                                width: _reelGrad1 == c['hex'] ? 2.5 : 1.5,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  const Text('Color 2 del Reel (distinto al Color 1):', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final c in _gradColorChoices)
                        if (c['hex'] != _reelGrad1)
                          GestureDetector(
                            onTap: () {
                              setState(() => _reelGrad2 = c['hex'] as String);
                              _saveReelConfig();
                            },
                            child: Container(
                              width: 28,
                              height: 28,
                              decoration: BoxDecoration(
                                color: c['color'] as Color,
                                shape: BoxShape.circle,
                                border: Border.all(
                                  color: _reelGrad2 == c['hex'] ? TrimixColors.ink : Colors.white,
                                  width: _reelGrad2 == c['hex'] ? 2.5 : 1.5,
                                ),
                              ),
                            ),
                          ),
                    ],
                  ),
                ],
              ],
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

        TrimixTabChangesBar(
          visible: _dirty,
          busy: _busy,
          label: 'Cambios sin aplicar en Diseño',
          onDiscard: _discardStyleChanges,
          onApply: _applyAllStyleChanges,
        ),

        TrimixStepNavBar(
          onBack: widget.onBack,
          nextLabel: 'Siguiente: Publicar',
          onNext: widget.onNext,
        ),
      ],
    );
  }

  Widget _buildSocialCaptionBody() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 8),
        const Text(
          'Revisa o edita la descripción que acompañará tu publicación en Instagram y Facebook antes de generar o publicar.',
          style: TextStyle(fontSize: 12, color: TrimixColors.muted, height: 1.4),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 6,
          children: [
            FilledButton.tonal(
              onPressed: _copyLoading ? null : () => _loadCopyDraft(resetDirty: false),
              child: const Text('Cargar sugerida', style: TextStyle(fontSize: 12)),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: TrimixColors.pink),
              onPressed: _copyLoading ? null : _applyToneSuggestedFill,
              child: const Text('Llenado por tono', style: TextStyle(fontSize: 12)),
            ),
            OutlinedButton.icon(
              onPressed: () {
                if (_captionCtrl.text.trim().isEmpty) return;
                Clipboard.setData(ClipboardData(text: _captionCtrl.text));
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Descripción copiada al portapapeles')),
                );
              },
              icon: const Icon(CupertinoIcons.doc_on_clipboard, size: 14),
              label: const Text('Copiar', style: TextStyle(fontSize: 12)),
            ),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _captionCtrl,
          maxLines: 6,
          style: const TextStyle(fontSize: 13, height: 1.42),
          decoration: const InputDecoration(
            labelText: 'Texto de la publicación',
            hintText: 'Toca "Cargar sugerida" para ver y editar tu descripción para redes...',
          ),
          onChanged: (v) {
            _copyDraft ??= <String, dynamic>{'stories': <dynamic>[], 'caption': v};
            _copyDraft!['caption'] = v;
            setState(() {
              _copyDirty = true;
              _dirty = true;
            });
            _notifyCopyChanged();
          },
        ),
      ],
    );
  }

  Widget _buildCopyEditorBody() {
    final storiesList = (_copyDraft?['stories'] as List<dynamic>?) ?? [];
    final storyCount = storiesList.isNotEmpty ? storiesList.length : 3;
    final tabs = <Map<String, String>>[
      for (var i = 0; i < storyCount; i++) {'id': 'story${i + 1}', 'label': 'Hist. ${i + 1}'},
      {'id': 'feed', 'label': 'Post 1:1'},
      {'id': 'reel', 'label': 'Reel'},
    ];
    if (!tabs.any((t) => t['id'] == _copyTab)) _copyTab = 'story1';

    Widget textInput({
      required String keyId,
      required String label,
      required String initialValue,
      required ValueChanged<String> onChanged,
      VoidCallback? onPropagate,
      int maxLines = 1,
    }) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: TextFormField(
                key: ValueKey('style-copy-$_loadedBrandId-$_copyRevision-$_copyTab-$keyId'),
                initialValue: initialValue,
                maxLines: maxLines,
                style: const TextStyle(fontSize: 13),
                decoration: InputDecoration(labelText: label),
                onChanged: (v) {
                  onChanged(v);
                  setState(() {
                    _copyDirty = true;
                    _dirty = true;
                  });
                  _notifyCopyChanged();
                },
              ),
            ),
            if (onPropagate != null) ...[
              const SizedBox(width: 6),
              Padding(
                padding: const EdgeInsets.only(top: 5),
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
                    minimumSize: const Size(0, 36),
                  ),
                  onPressed: onPropagate,
                  child: const Text('En todos', style: TextStyle(fontSize: 11)),
                ),
              ),
            ],
          ],
        ),
      );
    }

    Widget buildSlotFields(Map<String, dynamic> slot) {
      final cards = (slot['cards'] as List<dynamic>?) ?? [];
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          textInput(
            keyId: 'tag',
            label: 'Etiqueta superior',
            initialValue: (slot['tag'] ?? '').toString(),
            onChanged: (v) => slot['tag'] = v,
            onPropagate: () => _propagateFieldToAllFlyers(field: 'tag', value: (slot['tag'] ?? '').toString()),
          ),
          textInput(
            keyId: 'headline',
            label: 'Título principal',
            initialValue: (slot['headline'] ?? '').toString(),
            onChanged: (v) => slot['headline'] = v,
            onPropagate: () => _propagateFieldToAllFlyers(field: 'headline', value: (slot['headline'] ?? '').toString()),
          ),
          textInput(
            keyId: 'accent',
            label: 'Subtítulo / Acento',
            initialValue: (slot['accent'] ?? '').toString(),
            onChanged: (v) => slot['accent'] = v,
            onPropagate: () => _propagateFieldToAllFlyers(field: 'accent', value: (slot['accent'] ?? '').toString()),
          ),
          textInput(
            keyId: 'detail',
            label: 'Texto descriptivo del flyer',
            initialValue: (slot['detailDescription'] ?? '').toString(),
            maxLines: 2,
            onChanged: (v) => slot['detailDescription'] = v,
            onPropagate: () => _propagateFieldToAllFlyers(field: 'detailDescription', value: (slot['detailDescription'] ?? '').toString()),
          ),
          textInput(
            keyId: 'cta',
            label: 'Botón / CTA',
            initialValue: (slot['ctaLabel'] ?? '').toString(),
            onChanged: (v) => slot['ctaLabel'] = v,
            onPropagate: () => _propagateFieldToAllFlyers(field: 'ctaLabel', value: (slot['ctaLabel'] ?? '').toString()),
          ),
          for (var i = 0; i < cards.length; i++)
            if (cards[i] is Map<String, dynamic>) ...[
              textInput(
                keyId: 'ct_$i',
                label: 'Punto ${i + 1} · Título',
                initialValue: (cards[i]['title'] ?? '').toString(),
                onChanged: (v) => (cards[i] as Map<String, dynamic>)['title'] = v,
                onPropagate: () => _propagateFieldToAllFlyers(cardIndex: i, cardField: 'title', value: (cards[i]['title'] ?? '').toString()),
              ),
              textInput(
                keyId: 'cd_$i',
                label: 'Punto ${i + 1} · Detalle',
                initialValue: (cards[i]['desc'] ?? '').toString(),
                onChanged: (v) => (cards[i] as Map<String, dynamic>)['desc'] = v,
                onPropagate: () => _propagateFieldToAllFlyers(cardIndex: i, cardField: 'desc', value: (cards[i]['desc'] ?? '').toString()),
              ),
            ],
        ],
      );
    }

    Widget activeFields = const SizedBox.shrink();
    if (_copyDraft != null) {
      if (_copyTab.startsWith('story')) {
        final idx = (int.tryParse(_copyTab.replaceFirst('story', '')) ?? 1) - 1;
        if (idx >= 0 && idx < storiesList.length && storiesList[idx] is Map<String, dynamic>) {
          activeFields = buildSlotFields(storiesList[idx] as Map<String, dynamic>);
        }
      } else if (_copyTab == 'feed' && _copyDraft!['feed'] is Map<String, dynamic>) {
        activeFields = buildSlotFields(_copyDraft!['feed'] as Map<String, dynamic>);
      } else if (_copyTab == 'reel') {
        final reel = (_copyDraft!['reel'] as Map<String, dynamic>?) ?? {};
        final scenes = (reel['scenes'] as List<dynamic>?) ?? [];
        activeFields = Column(
          children: [
            for (var i = 0; i < scenes.length; i++)
              if (scenes[i] is Map<String, dynamic>) ...[
                textInput(
                  keyId: 'rh_$i',
                  label: 'Escena ${i + 1} · Titular',
                  initialValue: (scenes[i]['headline'] ?? '').toString(),
                  onChanged: (v) => (scenes[i] as Map<String, dynamic>)['headline'] = v,
                ),
                textInput(
                  keyId: 'rb_$i',
                  label: 'Escena ${i + 1} · Texto',
                  initialValue: (scenes[i]['body'] ?? '').toString(),
                  maxLines: 2,
                  onChanged: (v) => (scenes[i] as Map<String, dynamic>)['body'] = v,
                ),
              ],
          ],
        );
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _selectedTone,
                isExpanded: true,
                decoration: const InputDecoration(isDense: true, labelText: 'Tono sugerido'),
                items: _toneOptions
                    .map((t) => DropdownMenuItem(value: t['id']!, child: Text(t['label']!, style: const TextStyle(fontSize: 12.5))))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _selectedTone = v);
                },
              ),
            ),
            const SizedBox(width: 8),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: TrimixColors.pink),
              onPressed: _copyLoading ? null : _applyToneSuggestedFill,
              child: const Text('Llenar', style: TextStyle(fontSize: 12)),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            FilledButton.tonal(
              onPressed: _copyLoading ? null : () => _loadCopyDraft(resetDirty: true),
              child: Text(_copyDraft == null ? 'Cargar textos actuales' : 'Recargar', style: const TextStyle(fontSize: 12)),
            ),
            FilledButton.tonal(
              onPressed: _copyLoading ? null : _saveCurrentCopyAsTemplate,
              child: const Text('Guardar plantilla', style: TextStyle(fontSize: 12)),
            ),
            if (_copyTemplates.isNotEmpty)
              DropdownButton<String>(
                value: _selectedCopyTplId.isEmpty ? null : _selectedCopyTplId,
                hint: const Text('Invocar...', style: TextStyle(fontSize: 12)),
                items: _copyTemplates
                    .map((t) => DropdownMenuItem(value: t['id'].toString(), child: Text((t['name'] ?? '').toString(), style: const TextStyle(fontSize: 12))))
                    .toList(),
                onChanged: (v) {
                  setState(() => _selectedCopyTplId = v ?? '');
                  _invokeSelectedCopyTemplate();
                },
              ),
          ],
        ),
        if (_copyDraft != null) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              ActionChip(
                label: const Text('Mismos textos a todas las Historias', style: TextStyle(fontSize: 11.5)),
                onPressed: _syncToAllStories,
              ),
              ActionChip(
                label: const Text('A todos los archivos', style: TextStyle(fontSize: 11.5)),
                onPressed: _syncToAllFiles,
              ),
            ],
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 34,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: tabs.length,
              separatorBuilder: (_, __) => const SizedBox(width: 6),
              itemBuilder: (_, i) {
                final t = tabs[i];
                final active = _copyTab == t['id'];
                return ChoiceChip(
                  selected: active,
                  showCheckmark: false,
                  selectedColor: TrimixColors.pink.withValues(alpha: 0.14),
                  label: Text(t['label']!, style: TextStyle(fontSize: 12, color: active ? TrimixColors.pinkDeep : TrimixColors.inkSoft)),
                  onSelected: (_) => setState(() => _copyTab = t['id']!),
                );
              },
            ),
          ),
          const SizedBox(height: 10),
          activeFields,
        ] else if (_copyLoading)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 14),
            child: Center(child: CircularProgressIndicator(strokeWidth: 2.2, color: TrimixColors.pink)),
          ),
        if (_copyStatus.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(_copyStatus, style: const TextStyle(fontSize: 11.5, color: TrimixColors.pinkDeep)),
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
