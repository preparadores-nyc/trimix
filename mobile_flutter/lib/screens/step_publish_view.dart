import 'dart:async';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class StepPublishView extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? activeBrand;
  final List<String> selectedChannels;
  final String activeTemplateName;
  final String activeReelStyleName;
  final Future<void> Function() onRefresh;
  final VoidCallback onBack;
  final VoidCallback onOpenPlans;

  const StepPublishView({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.selectedChannels,
    required this.activeTemplateName,
    required this.activeReelStyleName,
    required this.onRefresh,
    required this.onBack,
    required this.onOpenPlans,
  });

  @override
  State<StepPublishView> createState() => _StepPublishViewState();
}

class _StepPublishViewState extends State<StepPublishView> {
  Map<String, dynamic>? _activeJob;
  Timer? _pollTimer;
  Timer? _etaTimer;

  bool _running = false;
  int _progress = 0;
  String _stageTitle = 'Listo para crear tus flyers';
  String _stageDetail = 'Toca "Vista previa" para diseñar tus 3 Historias, 1 Flyer Feed y 1 Video Reel.';
  String _cardState = 'idle'; // idle, running, done, warning, failed

  DateTime? _startedAt;
  DateTime? _etaTarget;
  String _clockLabel = '';

  String _schedTime = '11:00';
  bool _schedBusy = false;
  String _schedMsg = '';
  String _loadedBrandId = '';

  // Editor avanzado de textos antes de generar (1-20 Historias + Post + Reel + Descripción + Plantillas + Tonos)
  bool _copyExpanded = false;
  bool _copyLoading = false;
  bool _copyDirty = false;
  String _copyTab = 'story1';
  String _copyStatus = '';
  int _copyRevision = 0;
  Map<String, dynamic>? _copyDraft;
  String _selectedTone = 'moderno';
  String _selectedCopyTplId = '';
  List<Map<String, dynamic>> _copyTemplates = [];

  static const List<Map<String, String>> _scheduleHourOptions = [
    {'value': '05:00', 'label': '05:00 AM'},
    {'value': '06:00', 'label': '06:00 AM'},
    {'value': '07:00', 'label': '07:00 AM'},
    {'value': '08:00', 'label': '08:00 AM'},
    {'value': '09:00', 'label': '09:00 AM'},
    {'value': '10:00', 'label': '10:00 AM'},
    {'value': '11:00', 'label': '11:00 AM'},
    {'value': '12:00', 'label': '12:00 PM'},
    {'value': '13:00', 'label': '13:00 (1:00 PM)'},
    {'value': '14:00', 'label': '14:00 (2:00 PM)'},
    {'value': '15:00', 'label': '15:00 (3:00 PM)'},
    {'value': '16:00', 'label': '16:00 (4:00 PM)'},
    {'value': '17:00', 'label': '17:00 (5:00 PM)'},
    {'value': '18:00', 'label': '18:00 (6:00 PM)'},
  ];

  String _clampScheduleHour(String raw) {
    final parts = raw.split(':');
    final h = int.tryParse(parts.isNotEmpty ? parts[0] : '11') ?? 11;
    final clamped = h.clamp(5, 18);
    return '${clamped.toString().padLeft(2, '0')}:00';
  }

  static const List<Map<String, String>> _toneOptions = [
    {'id': 'moderno', 'label': 'Moderno y Fresco'},
    {'id': 'atrevido', 'label': 'Atrevido y Disruptivo'},
    {'id': 'corporativo', 'label': 'Corporativo y Ejecutivo'},
    {'id': 'clasico', 'label': 'Clásico y Confiable'},
    {'id': 'cercano', 'label': 'Cercano y Humano'},
    {'id': 'urgente', 'label': 'Directo / Oferta Urgente'},
    {'id': 'elegante', 'label': 'Elegante / Premium'},
  ];

  @override
  void initState() {
    super.initState();
    _syncBrand(widget.activeBrand);
  }

  @override
  void didUpdateWidget(covariant StepPublishView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.activeBrand?['id'] != _loadedBrandId) {
      _stopTimers();
      _copyDraft = null;
      _copyDirty = false;
      _copyExpanded = false;
      _copyStatus = '';
      _syncBrand(widget.activeBrand);
    }
  }

  void _syncBrand(Map<String, dynamic>? b) {
    if (b == null) return;
    _loadedBrandId = (b['id'] ?? '').toString();
    final sc = (b['schedule'] as Map<String, dynamic>?) ?? {};
    _schedTime = _clampScheduleHour((sc['time'] ?? '11:00').toString());
    _loadLatestJob(_loadedBrandId);
  }

  Future<void> _loadLatestJob(String brandId) async {
    try {
      final res = await widget.api.listJobs(brandId);
      final jobs = ((res['jobs'] as List<dynamic>?) ?? [])
          .where((j) => j is Map && j['manifest'] != null && j['mode'] != 'test_connection')
          .toList();
      if (!mounted) return;
      if (jobs.isNotEmpty) {
        final latest = Map<String, dynamic>.from(jobs.first as Map);
        setState(() {
          _activeJob = latest;
          _cardState = latest['status'] == 'failed'
              ? 'failed'
              : latest['status'] == 'completed_with_warnings'
                  ? 'warning'
                  : 'done';
          _progress = 100;
          _stageTitle = (latest['stageTitle'] ?? 'Último lote listo').toString();
          _stageDetail = (latest['stageDetail'] ?? 'Toca cualquier pieza para verla en grande.').toString();
        });
      } else {
        setState(() {
          _activeJob = null;
          _cardState = 'idle';
          _progress = 0;
          _clockLabel = '';
        });
      }
    } catch (_) {}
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
      _copyStatus = 'Cargando textos sugeridos para tus flyers y Video Reel...';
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
          _copyStatus = 'Textos cargados ($stCount Historias + Post + Reel) para "$prodName".';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _copyStatus = 'No se pudieron cargar los textos: $e');
      }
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
        setState(() {
          _copyDraft = _deepCloneMap(raw);
          _copyDirty = true;
          _copyRevision += 1;
          _copyStatus = 'Llenado sugerido aplicado en tono "$_selectedTone". Revisa o guarda como plantilla.';
        });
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
    final nameCtrl = TextEditingController(
      text: '${(b?['name'] ?? 'Mi plantilla').toString()} · $_selectedTone',
    );
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Guardar plantilla de textos'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Podrás invocar esta plantilla en cualquier página de tu cuenta.',
              style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: nameCtrl,
              autofocus: true,
              decoration: const InputDecoration(labelText: 'Nombre de la plantilla'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
        ],
      ),
    );
    if (ok != true || nameCtrl.text.trim().isEmpty) return;
    try {
      final res = await widget.api.saveCopyTemplate(
        name: nameCtrl.text.trim(),
        tone: _selectedTone,
        sourceBrandName: (b?['name'] ?? '').toString(),
        copy: _copyDraft!,
      );
      await _loadCopyTemplates();
      final savedId = (res['template']?['id'] ?? '').toString();
      if (mounted) {
        setState(() {
          if (savedId.isNotEmpty) _selectedCopyTplId = savedId;
          _copyStatus = 'Plantilla "${nameCtrl.text.trim()}" guardada en tu cuenta (reutilizable en cualquier página).';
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
    final curCount = (_copyDraft?['stories'] is List) ? (_copyDraft!['stories'] as List).length : 3;
    final stories = (cloned['stories'] is List) ? List<dynamic>.from(cloned['stories'] as List) : <dynamic>[];
    if (stories.isNotEmpty && stories.length < curCount) {
      final baseLen = stories.length;
      while (stories.length < curCount) {
        final dup = _deepCloneMap(stories[stories.length % baseLen] as Map);
        dup['index'] = stories.length + 1;
        stories.add(dup);
      }
      cloned['stories'] = stories;
    }
    setState(() {
      _copyDraft = {
        ...(_copyDraft ?? {}),
        if (cloned['stories'] != null) 'stories': cloned['stories'],
        if (cloned['feed'] != null) 'feed': cloned['feed'],
        if (cloned['reel'] != null) 'reel': cloned['reel'],
        if (cloned['caption'] != null) 'caption': cloned['caption'],
      };
      final tplTone = (tpl['tone'] ?? '').toString();
      if (_toneOptions.any((o) => o['id'] == tplTone)) _selectedTone = tplTone;
      _copyDirty = true;
      _copyRevision += 1;
      _copyStatus = 'Plantilla "${tpl['name']}" aplicada a esta página.';
    });
  }

  Future<void> _deleteSelectedCopyTemplate() async {
    if (_selectedCopyTplId.isEmpty) return;
    try {
      await widget.api.deleteCopyTemplate(_selectedCopyTplId);
      await _loadCopyTemplates();
      if (mounted) {
        setState(() => _copyStatus = 'Plantilla de textos eliminada de tu cuenta.');
      }
    } catch (e) {
      if (mounted) setState(() => _copyStatus = e.toString());
    }
  }

  Map<String, dynamic>? _activeFlyerSlot() {
    final draft = _copyDraft;
    if (draft == null) return null;
    if (_copyTab == 'feed' && draft['feed'] is Map<String, dynamic>) {
      return draft['feed'] as Map<String, dynamic>;
    }
    final stories = (draft['stories'] as List<dynamic>?) ?? [];
    if (_copyTab.startsWith('story')) {
      final idx = (int.tryParse(_copyTab.replaceFirst('story', '')) ?? 1) - 1;
      if (idx >= 0 && idx < stories.length && stories[idx] is Map<String, dynamic>) {
        return stories[idx] as Map<String, dynamic>;
      }
    }
    return stories.isNotEmpty && stories.first is Map<String, dynamic>
        ? stories.first as Map<String, dynamic>
        : null;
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
        .map((c) => <String, dynamic>{
              'title': (c['title'] ?? '').toString(),
              'desc': (c['desc'] ?? '').toString(),
            })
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
      _copyRevision += 1;
      _copyStatus = 'Mismos textos aplicados a las ${stories.length} Historias.';
    });
  }

  void _syncToAllFiles() {
    final src = _activeFlyerSlot();
    final draft = _copyDraft;
    if (src == null || draft == null) return;
    final stories = (draft['stories'] as List<dynamic>?) ?? [];
    for (final st in stories) {
      if (st is Map<String, dynamic>) _copySlotTextsInto(src, st);
    }
    if (draft['feed'] is Map<String, dynamic>) {
      _copySlotTextsInto(src, draft['feed'] as Map<String, dynamic>);
    }
    if (draft['reel'] is Map<String, dynamic>) {
      final reel = draft['reel'] as Map<String, dynamic>;
      final scenes = (reel['scenes'] as List<dynamic>?) ?? [];
      final srcCards = (src['cards'] as List<dynamic>?) ?? [];
      for (var i = 0; i < scenes.length; i++) {
        if (scenes[i] is Map<String, dynamic>) {
          final sc = scenes[i] as Map<String, dynamic>;
          sc['kicker'] = (src['tag'] ?? sc['kicker'] ?? '').toString();
          sc['headline'] = i == 0
              ? (src['headline'] ?? '').toString()
              : (i < srcCards.length && srcCards[i] is Map ? (srcCards[i]['title'] ?? src['accent'] ?? '').toString() : (src['accent'] ?? src['headline'] ?? '').toString());
          sc['body'] = i == 0
              ? (src['detailDescription'] ?? '').toString()
              : (i < srcCards.length && srcCards[i] is Map ? (srcCards[i]['desc'] ?? src['detailDescription'] ?? '').toString() : (src['detailDescription'] ?? '').toString());
        }
      }
      reel['ctaLabel'] = (src['ctaLabel'] ?? reel['ctaLabel'] ?? '').toString();
    }
    setState(() {
      _copyDirty = true;
      _copyRevision += 1;
      _copyStatus = 'Mismos textos aplicados a todos los archivos (${stories.length} Historias + Post + Reel).';
    });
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
    if (draft['reel'] is Map<String, dynamic>) {
      final reel = draft['reel'] as Map<String, dynamic>;
      if (field == 'ctaLabel') reel['ctaLabel'] = value;
      final scenes = (reel['scenes'] as List<dynamic>?) ?? [];
      for (final sc in scenes) {
        if (sc is Map<String, dynamic>) {
          if (field == 'headline') sc['headline'] = value;
          if (field == 'detailDescription') sc['body'] = value;
        }
      }
    }
    HapticFeedback.lightImpact();
    setState(() {
      _copyDirty = true;
      _copyStatus = 'Campo aplicado a los demás flyers (${targets.length} piezas).';
    });
  }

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

  void _markCopyDirty() {
    if (!_copyDirty) {
      setState(() {
        _copyDirty = true;
        _copyStatus = 'Textos personalizados activos: se usarán exactamente tus textos al generar.';
      });
    }
  }

  @override
  void dispose() {
    _stopTimers();
    super.dispose();
  }

  void _stopTimers() {
    _pollTimer?.cancel();
    _etaTimer?.cancel();
  }

  String _fmtMMSS(int totalSec) {
    final s = totalSec < 0 ? 0 : totalSec;
    final mm = (s ~/ 60).toString().padLeft(2, '0');
    final ss = (s % 60).toString().padLeft(2, '0');
    return '$mm:$ss';
  }

  void _startOrSyncEta(int etaSeconds) {
    final safe = etaSeconds < 4 ? 4 : etaSeconds;
    final desired = DateTime.now().add(Duration(seconds: safe));
    if (_etaTarget == null) {
      _startedAt = DateTime.now();
      _etaTarget = desired;
      _etaTimer?.cancel();
      _etaTimer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (!mounted || !_running) return;
        _updateClockLabel();
      });
    } else {
      final curMs = _etaTarget!.millisecondsSinceEpoch;
      final newMs = desired.millisecondsSinceEpoch;
      _etaTarget = DateTime.fromMillisecondsSinceEpoch((curMs * 0.45 + newMs * 0.55).round());
    }
    _updateClockLabel();
  }

  void _updateClockLabel() {
    if (!_running || _etaTarget == null) return;
    final rem = _etaTarget!.difference(DateTime.now()).inSeconds;
    setState(() {
      if (rem > 2) {
        _clockLabel = 'Quedan aprox. ${_fmtMMSS(rem)}';
      } else {
        final elapsed = _startedAt != null ? DateTime.now().difference(_startedAt!).inSeconds : 0;
        _clockLabel = 'Finalizando… (${_fmtMMSS(elapsed)})';
      }
    });
  }

  Future<void> _launchJob(String mode) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final reelStyle = (b['reelConfig']?['style'] ?? 'flyer_sync').toString();
    final initEta = (reelStyle == 'cinema_3d' ? 48 : 32) + (mode == 'publish' ? 15 : 0);

    _stopTimers();
    _etaTarget = null;
    setState(() {
      _running = true;
      _cardState = 'running';
      _progress = 10;
      _stageTitle = mode == 'publish' ? 'Creando y publicando...' : 'Creando tus vistas previas...';
      _stageDetail = 'Adaptando el mensaje, precios y diseño visual de tu página.';
    });
    _startOrSyncEta(initEta);

    try {
      final res = await widget.api.runJob(
        brandId: b['id'].toString(),
        mode: mode,
        targets: widget.selectedChannels,
        customCopy: (_copyDirty && _copyDraft != null) ? _copyDraft : null,
      );
      final job = Map<String, dynamic>.from(res['job'] as Map);
      final serverEta = (job['etaSeconds'] is num) ? (job['etaSeconds'] as num).round() : initEta;
      _startOrSyncEta(serverEta);
      _pollJob(job['id'].toString());
    } on TrimixApiException catch (e) {
      _stopTimers();
      setState(() {
        _running = false;
        _cardState = 'failed';
        _progress = 100;
        _clockLabel = '';
        _stageTitle = 'No se pudo iniciar';
        _stageDetail = e.message;
      });
      if (e.recommendedPlan != null) {
        widget.onOpenPlans();
      }
    } catch (e) {
      _stopTimers();
      setState(() {
        _running = false;
        _cardState = 'failed';
        _progress = 100;
        _clockLabel = '';
        _stageTitle = 'Error de conexión';
        _stageDetail = e.toString();
      });
    }
  }

  Future<void> _pollJob(String jobId) async {
    _pollTimer?.cancel();
    try {
      final res = await widget.api.getJob(jobId);
      final job = Map<String, dynamic>.from(res['job'] as Map);
      final status = (job['status'] ?? 'running').toString();
      final isRun = status == 'running' || status == 'waiting_2fa';

      if (!mounted) return;
      setState(() {
        _activeJob = job;
        _running = isRun;
        _progress = (job['progress'] is num) ? (job['progress'] as num).round() : (isRun ? 45 : 100);
        _stageTitle = (job['stageTitle'] ?? (isRun ? 'Creando tus flyers...' : '¡Lote listo!')).toString();
        _stageDetail = (job['stageDetail'] ?? job['errorFriendly'] ?? '').toString();
        _cardState = status == 'completed'
            ? 'done'
            : status == 'completed_with_warnings'
                ? 'warning'
                : status == 'failed'
                    ? 'failed'
                    : 'running';
      });

      if (isRun) {
        if (job['etaSeconds'] is num) {
          _startOrSyncEta((job['etaSeconds'] as num).round());
        }
        _pollTimer = Timer(const Duration(milliseconds: 1500), () => _pollJob(jobId));
      } else {
        _etaTimer?.cancel();
        final elapsed = (job['elapsedSec'] is num)
            ? (job['elapsedSec'] as num).round()
            : (_startedAt != null ? DateTime.now().difference(_startedAt!).inSeconds : 0);
        setState(() {
          _clockLabel = (_cardState == 'done' || _cardState == 'warning') && elapsed > 0
              ? 'Listo en ${_fmtMMSS(elapsed)}'
              : '';
        });
      }
    } catch (_) {
      _stopTimers();
      if (mounted) setState(() => _running = false);
    }
  }

  Future<void> _toggleSchedule(bool enable) async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _schedBusy = true);
    try {
      await widget.api.saveSchedule(
        b['id'].toString(),
        enabled: enable,
        time: _schedTime,
        targets: widget.selectedChannels,
      );
      await widget.onRefresh();
      if (mounted) {
        setState(() {
          _schedMsg = enable
              ? 'Programación diaria activada a las $_schedTime hrs.'
              : 'Programación diaria pausada.';
        });
      }
    } on TrimixApiException catch (e) {
      if (mounted) setState(() => _schedMsg = e.message);
      if (e.recommendedPlan != null) widget.onOpenPlans();
    } finally {
      if (mounted) setState(() => _schedBusy = false);
    }
  }

  void _openLightbox(List<Map<String, String>> items, int initialIndex) {
    Navigator.of(context).push(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => _TrimixLightboxScreen(items: items, initialIndex: initialIndex),
      ),
    );
  }

  Widget _buildCopyEditorCard() {
    final storiesList = (_copyDraft?['stories'] as List<dynamic>?) ?? [];
    final storyCount = storiesList.isNotEmpty ? storiesList.length : 3;
    final tabs = <Map<String, String>>[
      for (var i = 0; i < storyCount; i++)
        {'id': 'story${i + 1}', 'label': 'Historia ${i + 1}'},
      {'id': 'feed', 'label': 'Post 1:1'},
      {'id': 'reel', 'label': 'Video Reel'},
      {'id': 'caption', 'label': 'Descripción'},
    ];
    if (!tabs.any((t) => t['id'] == _copyTab)) {
      _copyTab = 'story1';
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: TrimixColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: _copyDirty ? TrimixColors.pink.withValues(alpha: 0.45) : TrimixColors.border,
        ),
      ),
      child: Column(
        children: [
          InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: () {
              final next = !_copyExpanded;
              setState(() => _copyExpanded = next);
              if (next && _copyDraft == null && !_copyLoading) {
                _loadCopyDraft(resetDirty: true);
              }
            },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Row(
                children: [
                  const Icon(CupertinoIcons.pencil_ellipsis_rectangle, size: 19, color: TrimixColors.pinkDeep),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Flexible(
                              child: Text(
                                'Ver y editar textos antes de generar',
                                style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                              ),
                            ),
                            const SizedBox(width: 6),
                            TrimixStatusChip(
                              label: _copyDirty ? 'Editado' : 'Plantillas · Tonos',
                              color: _copyDirty ? TrimixColors.ok : TrimixColors.pinkDeep,
                            ),
                          ],
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'Plantillas guardables, llenado por tono y sincronización entre flyers',
                          style: TextStyle(fontSize: 12, color: TrimixColors.muted),
                        ),
                      ],
                    ),
                  ),
                  Icon(
                    _copyExpanded ? Icons.keyboard_arrow_up_rounded : Icons.keyboard_arrow_down_rounded,
                    color: TrimixColors.muted,
                  ),
                ],
              ),
            ),
          ),
          if (_copyExpanded) ...[
            const Divider(height: 1, color: TrimixColors.border),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // 1) Plantillas de textos guardadas a nivel de cuenta (cualquier página)
                  Container(
                    padding: const EdgeInsets.all(10),
                    margin: const EdgeInsets.only(bottom: 10),
                    decoration: BoxDecoration(
                      color: TrimixColors.tint,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: TrimixColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Plantillas de textos de tu cuenta (reutilizables en cualquier página)',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                        ),
                        const SizedBox(height: 6),
                        DropdownButtonFormField<String>(
                          initialValue: _selectedCopyTplId.isEmpty ? '' : _selectedCopyTplId,
                          isExpanded: true,
                          decoration: const InputDecoration(isDense: true, contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 8)),
                          items: [
                            const DropdownMenuItem(value: '', child: Text('Elegir plantilla guardada...')),
                            for (final tpl in _copyTemplates)
                              DropdownMenuItem(
                                value: tpl['id'].toString(),
                                child: Text(
                                  '${tpl['name']} (${tpl['storiesCount'] ?? 3} hist.)',
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                          ],
                          onChanged: (v) => setState(() => _selectedCopyTplId = v ?? ''),
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            FilledButton.tonal(
                              onPressed: _selectedCopyTplId.isEmpty ? null : _invokeSelectedCopyTemplate,
                              child: const Text('Invocar', style: TextStyle(fontSize: 12)),
                            ),
                            FilledButton(
                              style: FilledButton.styleFrom(backgroundColor: TrimixColors.ink),
                              onPressed: _copyLoading ? null : _saveCurrentCopyAsTemplate,
                              child: const Text('Guardar plantilla', style: TextStyle(fontSize: 12)),
                            ),
                            if (_selectedCopyTplId.isNotEmpty)
                              TextButton(
                                onPressed: _deleteSelectedCopyTemplate,
                                child: const Text('Eliminar', style: TextStyle(fontSize: 12, color: TrimixColors.danger)),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  // 2) Llenado sugerido por tono
                  Container(
                    padding: const EdgeInsets.all(10),
                    margin: const EdgeInsets.only(bottom: 10),
                    decoration: BoxDecoration(
                      color: TrimixColors.tint,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: TrimixColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Llenado sugerido por tono',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                        ),
                        const SizedBox(height: 6),
                        Row(
                          children: [
                            Expanded(
                              child: DropdownButtonFormField<String>(
                                initialValue: _selectedTone,
                                isExpanded: true,
                                decoration: const InputDecoration(isDense: true, contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 8)),
                                items: _toneOptions
                                    .map((t) => DropdownMenuItem(value: t['id']!, child: Text(t['label']!, style: const TextStyle(fontSize: 13))))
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
                              child: const Text('Llenar', style: TextStyle(fontSize: 12.5)),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  // 3) Botones rápidos: mismos textos a todas las Historias o a todos los archivos
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      ActionChip(
                        avatar: const Icon(Icons.copy_all_rounded, size: 15, color: TrimixColors.pinkDeep),
                        label: const Text('Mismos textos a todas las Historias', style: TextStyle(fontSize: 11.5)),
                        onPressed: _copyDraft == null ? null : _syncToAllStories,
                      ),
                      ActionChip(
                        avatar: const Icon(Icons.layers_rounded, size: 15, color: TrimixColors.violet),
                        label: const Text('Mismos textos a todos los archivos', style: TextStyle(fontSize: 11.5)),
                        onPressed: _copyDraft == null ? null : _syncToAllFiles,
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),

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
                          backgroundColor: TrimixColors.tint,
                          side: BorderSide(
                            color: active ? TrimixColors.pink.withValues(alpha: 0.35) : Colors.transparent,
                          ),
                          label: Text(
                            t['label']!,
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: active ? FontWeight.w600 : FontWeight.w400,
                              color: active ? TrimixColors.pinkDeep : TrimixColors.inkSoft,
                            ),
                          ),
                          onSelected: (_) => setState(() => _copyTab = t['id']!),
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          _copyStatus.isNotEmpty
                              ? _copyStatus
                              : 'Si no editas nada, se generarán automáticamente.',
                          style: const TextStyle(fontSize: 12, color: TrimixColors.muted),
                        ),
                      ),
                      TextButton(
                        onPressed: _copyLoading ? null : () => _loadCopyDraft(resetDirty: true),
                        child: Text(
                          _copyDirty ? 'Restablecer' : 'Recargar',
                          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500),
                        ),
                      ),
                    ],
                  ),
                  if (_copyLoading)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 16),
                      child: Center(
                        child: SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(strokeWidth: 2.2, color: TrimixColors.pink),
                        ),
                      ),
                    )
                  else if (_copyDraft != null)
                    _buildCopyTabFields(_copyDraft!),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildCopyTabFields(Map<String, dynamic> draft) {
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
                key: ValueKey('$_loadedBrandId-$_copyRevision-$_copyTab-$keyId'),
                initialValue: initialValue,
                maxLines: maxLines,
                style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w400, color: TrimixColors.ink),
                decoration: InputDecoration(labelText: label),
                onChanged: (v) {
                  onChanged(v);
                  _markCopyDirty();
                },
              ),
            ),
            if (onPropagate != null) ...[
              const SizedBox(width: 6),
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
                    minimumSize: const Size(0, 38),
                    side: BorderSide(color: TrimixColors.pink.withValues(alpha: 0.35)),
                    foregroundColor: TrimixColors.pinkDeep,
                  ),
                  onPressed: onPropagate,
                  child: const Text('En todos', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                ),
              ),
            ],
          ],
        ),
      );
    }

    Widget flyerEditor(Map<String, dynamic> slot) {
      final cards = (slot['cards'] as List<dynamic>?) ?? [];
      final prodName = (slot['productName'] ?? '').toString();
      final prodPrice = (slot['productPrice'] ?? '').toString();
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (prodName.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                'Producto: $prodName${prodPrice.isNotEmpty ? ' · $prodPrice' : ''}',
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep),
              ),
            ),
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
            label: 'Subtítulo / Acento destacado',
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
          if (cards.isNotEmpty) ...[
            const Padding(
              padding: EdgeInsets.only(top: 4, bottom: 8),
              child: Text(
                'Puntos destacados (toca "En todos" para copiar ese campo a los demás flyers)',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: TrimixColors.inkSoft),
              ),
            ),
            for (var i = 0; i < cards.length; i++)
              if (cards[i] is Map<String, dynamic>) ...[
                textInput(
                  keyId: 'c_t_$i',
                  label: 'Punto ${i + 1} · Título',
                  initialValue: (cards[i]['title'] ?? '').toString(),
                  onChanged: (v) => (cards[i] as Map<String, dynamic>)['title'] = v,
                  onPropagate: () => _propagateFieldToAllFlyers(
                    cardIndex: i,
                    cardField: 'title',
                    value: (cards[i]['title'] ?? '').toString(),
                  ),
                ),
                textInput(
                  keyId: 'c_d_$i',
                  label: 'Punto ${i + 1} · Detalle',
                  initialValue: (cards[i]['desc'] ?? '').toString(),
                  onChanged: (v) => (cards[i] as Map<String, dynamic>)['desc'] = v,
                  onPropagate: () => _propagateFieldToAllFlyers(
                    cardIndex: i,
                    cardField: 'desc',
                    value: (cards[i]['desc'] ?? '').toString(),
                  ),
                ),
              ],
          ],
        ],
      );
    }

    if (_copyTab.startsWith('story')) {
      final idx = (int.tryParse(_copyTab.replaceFirst('story', '')) ?? 1) - 1;
      final stories = (draft['stories'] as List<dynamic>?) ?? [];
      if (idx >= 0 && idx < stories.length && stories[idx] is Map<String, dynamic>) {
        return flyerEditor(stories[idx] as Map<String, dynamic>);
      }
      return const SizedBox.shrink();
    }

    if (_copyTab == 'feed') {
      final feed = draft['feed'];
      if (feed is Map<String, dynamic>) return flyerEditor(feed);
      return const SizedBox.shrink();
    }

    if (_copyTab == 'reel') {
      final reel = (draft['reel'] as Map<String, dynamic>?) ?? <String, dynamic>{};
      final scenes = (reel['scenes'] as List<dynamic>?) ?? [];
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < scenes.length; i++)
            if (scenes[i] is Map<String, dynamic>)
              Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: TrimixColors.bg,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: TrimixColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Escena ${i + 1} del Video Reel',
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                    ),
                    const SizedBox(height: 8),
                    textInput(
                      keyId: 'r_k_$i',
                      label: 'Etiqueta corta',
                      initialValue: (scenes[i]['kicker'] ?? '').toString(),
                      onChanged: (v) => (scenes[i] as Map<String, dynamic>)['kicker'] = v,
                    ),
                    textInput(
                      keyId: 'r_h_$i',
                      label: 'Titular en pantalla',
                      initialValue: (scenes[i]['headline'] ?? '').toString(),
                      onChanged: (v) => (scenes[i] as Map<String, dynamic>)['headline'] = v,
                    ),
                    textInput(
                      keyId: 'r_b_$i',
                      label: 'Texto de la escena',
                      initialValue: (scenes[i]['body'] ?? '').toString(),
                      maxLines: 2,
                      onChanged: (v) => (scenes[i] as Map<String, dynamic>)['body'] = v,
                    ),
                    textInput(
                      keyId: 'r_c_$i',
                      label: 'Subtítulo animado',
                      initialValue: (scenes[i]['captionText'] ?? '').toString(),
                      onChanged: (v) => (scenes[i] as Map<String, dynamic>)['captionText'] = v,
                    ),
                  ],
                ),
              ),
          textInput(
            keyId: 'r_cta',
            label: 'Botón de cierre del Reel (CTA)',
            initialValue: (reel['ctaLabel'] ?? '').toString(),
            onChanged: (v) => reel['ctaLabel'] = v,
          ),
          textInput(
            keyId: 'r_note',
            label: 'Nota final opcional',
            initialValue: (reel['note'] ?? '').toString(),
            onChanged: (v) => reel['note'] = v,
          ),
        ],
      );
    }

    return textInput(
      keyId: 'caption_txt',
      label: 'Descripción de la publicación en redes',
      initialValue: (draft['caption'] ?? '').toString(),
      maxLines: 5,
      onChanged: (v) => draft['caption'] = v,
    );
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final sc = (b?['schedule'] as Map<String, dynamic>?) ?? {};
    final scEnabled = sc['enabled'] == true;
    final manifest = _activeJob?['manifest'] as Map<String, dynamic>?;
    final jobId = (_activeJob?['id'] ?? '').toString();

    final mediaItems = <Map<String, String>>[];
    if (manifest != null && jobId.isNotEmpty) {
      final mStories = (manifest['stories'] as List<dynamic>?) ?? [];
      final totalStories = mStories.isNotEmpty ? mStories.length : 3;
      for (final raw in mStories) {
        final s = raw as Map<String, dynamic>;
        mediaItems.add({
          'type': 'image',
          'badge': 'Historia ${s['index']}/$totalStories',
          'title': (s['title'] ?? 'Historia 9:16').toString(),
          'url': widget.api.resolveUrl('/api/batches/$jobId/${s['fileName']}'),
        });
      }
      if (manifest['feedFlyer'] is Map) {
        final f = manifest['feedFlyer'] as Map<String, dynamic>;
        mediaItems.add({
          'type': 'image',
          'badge': 'Post 1:1',
          'title': (f['title'] ?? 'Post Cuadrado 1:1').toString(),
          'url': widget.api.resolveUrl('/api/batches/$jobId/${f['fileName']}'),
        });
      }
      if (manifest['feedReel'] is Map) {
        final r = manifest['feedReel'] as Map<String, dynamic>;
        mediaItems.add({
          'type': 'video',
          'badge': 'Reel MP4',
          'title': (r['title'] ?? 'Video Reel').toString(),
          'url': widget.api.resolveUrl('/api/batches/$jobId/${r['fileName']}'),
        });
      }
    }

    final caption = (manifest?['caption'] ?? '').toString();

    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 14, 18, 36),
      children: [
        const TrimixSectionHeader(
          kicker: 'Paso 5 de 5',
          title: 'Genera y publica',
          subtitle: 'Crea tus 3 Historias, 1 Flyer Feed y 1 Video Reel con reloj contador en tiempo real.',
        ),

        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            TrimixStatusChip(label: (b?['name'] ?? 'Mi Página').toString(), color: TrimixColors.ink),
            TrimixStatusChip(label: 'Flyer: ${widget.activeTemplateName}', color: TrimixColors.pinkDeep),
            TrimixStatusChip(label: 'Reel: ${widget.activeReelStyleName}', color: TrimixColors.violet),
          ],
        ),

        const SizedBox(height: 14),

        // Editor opcional de textos antes de generar
        _buildCopyEditorCard(),

        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(0, 46),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
                ),
                onPressed: _running ? null : () => _launchJob('preview'),
                icon: const Icon(CupertinoIcons.sparkles, size: 16),
                label: const Text('Vista previa', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500)),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TrimixGradientButton(
                label: 'Publicar 3+1',
                icon: CupertinoIcons.paperplane_fill,
                loading: _running,
                onPressed: _running ? null : () => _launchJob('publish'),
              ),
            ),
          ],
        ),

        const SizedBox(height: 16),

        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: _cardState == 'done'
                ? TrimixColors.ok.withValues(alpha: 0.06)
                : _cardState == 'failed'
                    ? TrimixColors.danger.withValues(alpha: 0.06)
                    : TrimixColors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: _cardState == 'running'
                  ? TrimixColors.pink.withValues(alpha: 0.45)
                  : _cardState == 'done'
                      ? TrimixColors.ok.withValues(alpha: 0.35)
                      : TrimixColors.border,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      _stageTitle,
                      style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: TrimixColors.ink),
                    ),
                  ),
                  Text(
                    '$_progress%',
                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5, color: TrimixColors.pinkDeep),
                  ),
                ],
              ),
              if (_clockLabel.isNotEmpty) ...[
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: _cardState == 'done'
                        ? TrimixColors.ok.withValues(alpha: 0.12)
                        : TrimixColors.pink.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        _cardState == 'done' ? CupertinoIcons.checkmark_circle_fill : CupertinoIcons.timer_fill,
                        size: 13.5,
                        color: _cardState == 'done' ? TrimixColors.ok : TrimixColors.pinkDeep,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        _clockLabel,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: _cardState == 'done' ? TrimixColors.ok : TrimixColors.pinkDeep,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 6),
              Text(_stageDetail, style: const TextStyle(fontSize: 13, color: TrimixColors.muted, height: 1.4)),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: _progress / 100.0,
                  minHeight: 6,
                  backgroundColor: TrimixColors.tint,
                  valueColor: AlwaysStoppedAnimation<Color>(
                    _cardState == 'done' ? TrimixColors.ok : TrimixColors.pink,
                  ),
                ),
              ),
            ],
          ),
        ),

        if (mediaItems.isNotEmpty) ...[
          const SizedBox(height: 20),
          Row(
            children: [
              const Text(
                'Vistas previas generadas',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
              ),
              const Spacer(),
              TrimixStatusChip(label: '${mediaItems.length} piezas', color: TrimixColors.ok),
            ],
          ),
          const SizedBox(height: 10),
          SizedBox(
            height: 244,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              itemCount: mediaItems.length,
              separatorBuilder: (_, __) => const SizedBox(width: 10),
              itemBuilder: (_, idx) {
                final it = mediaItems[idx];
                final isVideo = it['type'] == 'video';
                return GestureDetector(
                  onTap: () => isVideo
                      ? launchUrl(Uri.parse(it['url']!), mode: LaunchMode.externalApplication)
                      : _openLightbox(mediaItems, idx),
                  child: Container(
                    width: 148,
                    decoration: BoxDecoration(
                      color: const Color(0xFF11131E),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: TrimixColors.border),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        if (isVideo)
                          Container(
                            decoration: const BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                                colors: [Color(0xFF1E1B4B), Color(0xFF831843)],
                              ),
                            ),
                            child: const Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(CupertinoIcons.play_circle_fill, size: 48, color: Colors.white),
                                SizedBox(height: 8),
                                Text(
                                  'Reproducir Reel',
                                  style: TextStyle(color: Colors.white, fontWeight: FontWeight.w500, fontSize: 12.5),
                                ),
                              ],
                            ),
                          )
                        else
                          Image.network(it['url']!, fit: BoxFit.cover),
                        Positioned(
                          top: 8,
                          left: 8,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.72),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              it['badge']!,
                              style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w500),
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

        if (caption.isNotEmpty) ...[
          const SizedBox(height: 18),
          Row(
            children: [
              const Text('Descripción para redes', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14.5)),
              const Spacer(),
              TextButton.icon(
                onPressed: () {
                  Clipboard.setData(ClipboardData(text: caption));
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Descripción copiada al portapapeles')),
                  );
                },
                icon: const Icon(CupertinoIcons.doc_on_clipboard, size: 15),
                label: const Text('Copiar', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
              ),
            ],
          ),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: TrimixColors.surface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: TrimixColors.border),
            ),
            child: Text(caption, style: const TextStyle(fontSize: 13, height: 1.48, color: TrimixColors.inkSoft)),
          ),
        ],

        const SizedBox(height: 20),
        const Divider(height: 1, color: TrimixColors.border),
        const SizedBox(height: 16),

        Row(
          children: [
            const Expanded(
              child: Text(
                'Programación diaria automática',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
              ),
            ),
            TrimixStatusChip(
              label: scEnabled ? 'Activa · $_schedTime' : 'Manual',
              color: scEnabled ? TrimixColors.ok : TrimixColors.muted,
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _clampScheduleHour(_schedTime),
                decoration: const InputDecoration(labelText: 'Hora diaria (5:00 AM a 18:00 PM · Chile)'),
                items: _scheduleHourOptions
                    .map((h) => DropdownMenuItem(value: h['value'], child: Text(h['label']!, style: const TextStyle(fontSize: 13.5))))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _schedTime = v);
                },
              ),
            ),
            const SizedBox(width: 10),
            FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: TrimixColors.ink,
                minimumSize: const Size(0, 46),
              ),
              onPressed: _schedBusy ? null : () => _toggleSchedule(true),
              child: Text(scEnabled ? 'Actualizar' : 'Iniciar auto', style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500)),
            ),
          ],
        ),
        if (scEnabled)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: _schedBusy ? null : () => _toggleSchedule(false),
              style: TextButton.styleFrom(foregroundColor: TrimixColors.danger),
              child: const Text('Pausar programación diaria', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
            ),
          ),
        if (_schedMsg.isNotEmpty)
          Text(_schedMsg, style: const TextStyle(fontSize: 12.5, color: TrimixColors.pinkDeep, fontWeight: FontWeight.w500)),

        const SizedBox(height: 12),
        TrimixPresetTemplateCard(
          api: widget.api,
          activeBrand: widget.activeBrand,
          section: 'schedule',
          title: 'Plantillas guardadas de Horario y Canales',
          subtitle: 'Reutiliza tus horarios (05:00–18:00) y canales en cualquier página.',
          onApplied: widget.onRefresh,
        ),

        const SizedBox(height: 8),
        TrimixPresetTemplateCard(
          api: widget.api,
          activeBrand: widget.activeBrand,
          section: 'full_page',
          title: 'Plantilla completa de página (toda la configuración)',
          subtitle: 'Guarda todos los ajustes actuales de esta página (Temas, Flyer, Paletas, Reel y Horario) para invocarlos desde cualquier otra página de tu cuenta.',
          prominent: true,
          copyProvider: () => _copyDraft,
          onAppliedWithCopy: (appliedCopy) async {
            if (appliedCopy != null && mounted) {
              setState(() {
                _copyDraft = _deepCloneMap(appliedCopy);
                _copyDirty = true;
                _copyRevision += 1;
              });
            }
            await widget.onRefresh();
          },
          onApplied: widget.onRefresh,
        ),

        TrimixStepNavBar(onBack: widget.onBack),
      ],
    );
  }
}

class _TrimixLightboxScreen extends StatefulWidget {
  final List<Map<String, String>> items;
  final int initialIndex;

  const _TrimixLightboxScreen({required this.items, required this.initialIndex});

  @override
  State<_TrimixLightboxScreen> createState() => _TrimixLightboxScreenState();
}

class _TrimixLightboxScreenState extends State<_TrimixLightboxScreen> {
  late final PageController _pageCtrl;
  late int _current;

  @override
  void initState() {
    super.initState();
    _current = widget.initialIndex;
    _pageCtrl = PageController(initialPage: widget.initialIndex);
  }

  @override
  void dispose() {
    _pageCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cur = widget.items[_current];
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(cur['badge'] ?? 'Vista previa', style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w500)),
        actions: [
          IconButton(
            tooltip: 'Abrir / Descargar',
            icon: const Icon(CupertinoIcons.arrow_down_circle),
            onPressed: () => launchUrl(Uri.parse(cur['url']!), mode: LaunchMode.externalApplication),
          ),
        ],
      ),
      body: PageView.builder(
        controller: _pageCtrl,
        itemCount: widget.items.length,
        onPageChanged: (i) => setState(() => _current = i),
        itemBuilder: (_, idx) {
          final item = widget.items[idx];
          if (item['type'] == 'video') {
            return Center(
              child: FilledButton.icon(
                onPressed: () => launchUrl(Uri.parse(item['url']!), mode: LaunchMode.externalApplication),
                icon: const Icon(CupertinoIcons.play_fill),
                label: const Text('Reproducir Video Reel MP4'),
              ),
            );
          }
          return InteractiveViewer(
            child: Center(
              child: Image.network(item['url']!, fit: BoxFit.contain),
            ),
          );
        },
      ),
    );
  }
}
