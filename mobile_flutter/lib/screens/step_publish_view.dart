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
  final Map<String, dynamic>? sharedCopyDraft;
  final bool sharedCopyDirty;
  final Map<String, dynamic>? workingCalendarDay;
  final Future<void> Function()? onSaveFinalWorkingDay;
  final VoidCallback? onExitWorkingDay;
  final void Function(Map<String, dynamic>? draft, bool dirty)? onCopyDraftChanged;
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
    this.sharedCopyDraft,
    this.sharedCopyDirty = false,
    this.workingCalendarDay,
    this.onSaveFinalWorkingDay,
    this.onExitWorkingDay,
    this.onCopyDraftChanged,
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
  String _savedSchedTime = '11:00';
  bool _schedDirty = false;
  bool _schedBusy = false;
  String _schedMsg = '';
  String _loadedBrandId = '';

  // Matriz granular de distribución por red (Uniforme vs Personalizado por red)
  String _pmMode = 'uniform'; // 'uniform' | 'per_network'
  bool _pmIgEnabled = true;
  bool _pmFbEnabled = true;
  bool _pmIgStories = true;
  bool _pmIgFeed = true;
  bool _pmIgReel = true;
  bool _pmFbStories = true;
  bool _pmFbFeed = true;
  bool _pmFbReel = true;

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
      _syncBrand(widget.activeBrand);
    }
  }

  void _syncBrand(Map<String, dynamic>? b) {
    if (b == null) return;
    _loadedBrandId = (b['id'] ?? '').toString();
    final sc = (b['schedule'] as Map<String, dynamic>?) ?? {};
    _schedTime = _clampScheduleHour((sc['time'] ?? '11:00').toString());
    _savedSchedTime = _schedTime;
    _schedDirty = false;
    _syncPublishMatrixFromBrand(b);
    _loadLatestJob(_loadedBrandId);
  }

  void _syncPublishMatrixFromBrand(Map<String, dynamic>? b) {
    if (b == null) return;
    final dk = (widget.workingCalendarDay?['dateKey'] ?? '').toString();
    final calCfg = b['calendarConfig'];
    final dayPlans = calCfg is Map ? calCfg['dayPlans'] : null;
    final dayEntry = (dk.isNotEmpty && dayPlans is Map) ? dayPlans[dk] : null;
    final rawDayPm = dayEntry is Map ? dayEntry['publishMatrix'] : null;
    final pm = (rawDayPm is Map ? rawDayPm : (b['publishMatrix'] is Map ? b['publishMatrix'] : null)) as Map?;
    if (pm == null) {
      _pmMode = 'uniform';
      _pmIgEnabled = widget.selectedChannels.contains('instagram');
      _pmFbEnabled = widget.selectedChannels.contains('facebook');
      _pmIgStories = true;
      _pmIgFeed = true;
      _pmIgReel = true;
      _pmFbStories = true;
      _pmFbFeed = true;
      _pmFbReel = true;
      return;
    }
    _pmMode = pm['mode'] == 'per_network' ? 'per_network' : 'uniform';
    final ig = (pm['instagram'] is Map) ? pm['instagram'] as Map : const {};
    final fb = (pm['facebook'] is Map) ? pm['facebook'] as Map : const {};
    _pmIgEnabled = ig['enabled'] != false;
    _pmFbEnabled = fb['enabled'] != false;
    _pmIgStories = ig['stories'] != false;
    _pmIgFeed = ig['feedPost'] != false;
    _pmIgReel = ig['reel'] != false;
    _pmFbStories = fb['stories'] != false;
    _pmFbFeed = fb['feedPost'] != false;
    _pmFbReel = fb['reel'] != false;
  }

  Map<String, dynamic> _buildPublishMatrixPayload() {
    if (_pmMode == 'uniform') {
      return {
        'mode': 'uniform',
        'uniform': {'stories': _pmIgStories, 'feedPost': _pmIgFeed, 'reel': _pmIgReel},
        'instagram': {'enabled': _pmIgEnabled, 'stories': _pmIgStories, 'feedPost': _pmIgFeed, 'reel': _pmIgReel},
        'facebook': {'enabled': _pmFbEnabled, 'stories': _pmIgStories, 'feedPost': _pmIgFeed, 'reel': _pmIgReel},
      };
    }
    return {
      'mode': 'per_network',
      'instagram': {'enabled': _pmIgEnabled, 'stories': _pmIgStories, 'feedPost': _pmIgFeed, 'reel': _pmIgReel},
      'facebook': {'enabled': _pmFbEnabled, 'stories': _pmFbStories, 'feedPost': _pmFbFeed, 'reel': _pmFbReel},
    };
  }

  Future<void> _persistPublishMatrix() async {
    final b = widget.activeBrand;
    if (b == null) return;
    final pm = _buildPublishMatrixPayload();
    final dk = (widget.workingCalendarDay?['dateKey'] ?? '').toString();
    try {
      if (dk.isNotEmpty) {
        final dayOffset = (widget.workingCalendarDay?['dayOffset'] is num)
            ? (widget.workingCalendarDay!['dayOffset'] as num).round()
            : 0;
        final existing = (b['calendarConfig']?['dayPlans']?[dk] is Map)
            ? Map<String, dynamic>.from(b['calendarConfig']['dayPlans'][dk] as Map)
            : <String, dynamic>{};
        existing['publishMatrix'] = pm;
        await widget.api.saveCalendarDayPlan(b['id'].toString(), dateKey: dk, dayOffset: dayOffset, dayPlan: existing);
      } else {
        await widget.api.saveBrand({'id': b['id'], 'publishMatrix': pm});
      }
    } catch (_) {}
  }

  Future<void> _resetTab() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _schedBusy = true);
    try {
      await widget.api.resetBrandTab(b['id'].toString(), 'publish');
      await widget.onRefresh();
      if (mounted) {
        _syncBrand(widget.activeBrand);
        setState(() => _schedMsg = 'Pestaña Publicar reestablecida a valores de fábrica.');
      }
    } catch (e) {
      if (mounted) setState(() => _schedMsg = e.toString());
    } finally {
      if (mounted) setState(() => _schedBusy = false);
    }
  }

  void _discardPublishChanges() {
    setState(() {
      _schedTime = _savedSchedTime;
      _schedDirty = false;
      _schedMsg = 'Cambios descartados.';
    });
  }

  Future<void> _applyPublishChanges() async {
    final sc = (widget.activeBrand?['schedule'] as Map<String, dynamic>?) ?? {};
    await _toggleSchedule(sc['enabled'] == true);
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
      final effectiveCopy = (widget.sharedCopyDirty && widget.sharedCopyDraft != null)
          ? widget.sharedCopyDraft
          : null;
      final workingOffset = widget.workingCalendarDay?['dayOffset'] is num
          ? (widget.workingCalendarDay!['dayOffset'] as num).round()
          : null;
      final pmPayload = _buildPublishMatrixPayload();
      final pmTargets = <String>[
        if (_pmIgEnabled) 'instagram',
        if (_pmFbEnabled) 'facebook',
      ];
      final res = await widget.api.runJob(
        brandId: b['id'].toString(),
        mode: mode,
        targets: pmTargets.isNotEmpty ? pmTargets : widget.selectedChannels,
        publishMatrix: pmPayload,
        dayOffset: workingOffset,
        customCopy: effectiveCopy,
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
          _savedSchedTime = _schedTime;
          _schedDirty = false;
          _schedMsg = enable
              ? '✓ Programación diaria activada a las $_schedTime hrs.'
              : '✓ Programación diaria pausada.';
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
        TrimixSectionHeader(
          kicker: 'Paso 5 de 5',
          title: 'Genera y publica',
          subtitle: 'Crea tus 3 Historias, 1 Flyer Feed y 1 Video Reel con reloj contador en tiempo real.',
          trailing: TrimixResetTabButton(
            tabLabel: 'Publicar',
            busy: _schedBusy,
            onConfirmedReset: _resetTab,
          ),
        ),

        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (widget.workingCalendarDay != null)
              TrimixStatusChip(
                label: '📅 ${widget.workingCalendarDay!['label'] ?? widget.workingCalendarDay!['dateKey']}',
                color: TrimixColors.pinkDeep,
              ),
            TrimixStatusChip(label: (b?['name'] ?? 'Mi Página').toString(), color: TrimixColors.ink),
            TrimixStatusChip(label: 'Flyer: ${widget.activeTemplateName}', color: TrimixColors.pinkDeep),
            TrimixStatusChip(label: 'Reel: ${widget.activeReelStyleName}', color: TrimixColors.violet),
            if (widget.sharedCopyDirty)
              const TrimixStatusChip(label: 'Textos editados activos', color: TrimixColors.ok),
          ],
        ),

        const SizedBox(height: 12),

        // Distribución por red y formatos (Uniforme o Personalizado por red)
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: TrimixColors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: TrimixColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                widget.workingCalendarDay != null
                    ? 'Qué publicar en cada red (${widget.workingCalendarDay!['label'] ?? widget.workingCalendarDay!['dateKey']})'
                    : 'Qué contenido publicar en cada red',
                style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: TrimixColors.ink),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: ChoiceChip(
                      selected: _pmMode == 'uniform',
                      showCheckmark: false,
                      selectedColor: TrimixColors.pink,
                      label: Text('Uniforme', style: TextStyle(fontSize: 12, color: _pmMode == 'uniform' ? Colors.white : TrimixColors.ink)),
                      onSelected: (_) {
                        setState(() => _pmMode = 'uniform');
                        _persistPublishMatrix();
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: ChoiceChip(
                      selected: _pmMode == 'per_network',
                      showCheckmark: false,
                      selectedColor: TrimixColors.pink,
                      label: Text('Personalizado por red', style: TextStyle(fontSize: 12, color: _pmMode == 'per_network' ? Colors.white : TrimixColors.ink)),
                      onSelected: (_) {
                        setState(() => _pmMode = 'per_network');
                        _persistPublishMatrix();
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              if (_pmMode == 'uniform') ...[
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    FilterChip(
                      label: const Text('Instagram', style: TextStyle(fontSize: 11.5)),
                      selected: _pmIgEnabled,
                      onSelected: (v) {
                        setState(() => _pmIgEnabled = v);
                        _persistPublishMatrix();
                      },
                    ),
                    FilterChip(
                      label: const Text('Facebook', style: TextStyle(fontSize: 11.5)),
                      selected: _pmFbEnabled,
                      onSelected: (v) {
                        setState(() => _pmFbEnabled = v);
                        _persistPublishMatrix();
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    FilterChip(
                      label: Text(
                        'Historias (${((b?['dailyStoriesProductCount'] is num) && (b!['dailyStoriesProductCount'] as num) > 1) ? b['dailyStoriesProductCount'] : 3})',
                        style: const TextStyle(fontSize: 11.5),
                      ),
                      selected: _pmIgStories,
                      onSelected: (v) {
                        setState(() {
                          _pmIgStories = v;
                          _pmFbStories = v;
                        });
                        _persistPublishMatrix();
                      },
                    ),
                    FilterChip(
                      label: const Text('Post 1:1', style: TextStyle(fontSize: 11.5)),
                      selected: _pmIgFeed,
                      onSelected: (v) {
                        setState(() {
                          _pmIgFeed = v;
                          _pmFbFeed = v;
                        });
                        _persistPublishMatrix();
                      },
                    ),
                    FilterChip(
                      label: const Text('Video Reel', style: TextStyle(fontSize: 11.5)),
                      selected: _pmIgReel,
                      onSelected: (v) {
                        setState(() {
                          _pmIgReel = v;
                          _pmFbReel = v;
                        });
                        _persistPublishMatrix();
                      },
                    ),
                  ],
                ),
              ] else ...[
                CheckboxListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Instagram', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                  value: _pmIgEnabled,
                  onChanged: (v) {
                    setState(() => _pmIgEnabled = v == true);
                    _persistPublishMatrix();
                  },
                ),
                if (_pmIgEnabled)
                  Wrap(
                    spacing: 6,
                    children: [
                      FilterChip(label: const Text('Historias', style: TextStyle(fontSize: 11)), selected: _pmIgStories, onSelected: (v) { setState(() => _pmIgStories = v); _persistPublishMatrix(); }),
                      FilterChip(label: const Text('Post 1:1', style: TextStyle(fontSize: 11)), selected: _pmIgFeed, onSelected: (v) { setState(() => _pmIgFeed = v); _persistPublishMatrix(); }),
                      FilterChip(label: const Text('Reel', style: TextStyle(fontSize: 11)), selected: _pmIgReel, onSelected: (v) { setState(() => _pmIgReel = v); _persistPublishMatrix(); }),
                    ],
                  ),
                CheckboxListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Facebook', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                  value: _pmFbEnabled,
                  onChanged: (v) {
                    setState(() => _pmFbEnabled = v == true);
                    _persistPublishMatrix();
                  },
                ),
                if (_pmFbEnabled)
                  Wrap(
                    spacing: 6,
                    children: [
                      FilterChip(label: const Text('Historias', style: TextStyle(fontSize: 11)), selected: _pmFbStories, onSelected: (v) { setState(() => _pmFbStories = v); _persistPublishMatrix(); }),
                      FilterChip(label: const Text('Post 1:1', style: TextStyle(fontSize: 11)), selected: _pmFbFeed, onSelected: (v) { setState(() => _pmFbFeed = v); _persistPublishMatrix(); }),
                      FilterChip(label: const Text('Reel', style: TextStyle(fontSize: 11)), selected: _pmFbReel, onSelected: (v) { setState(() => _pmFbReel = v); _persistPublishMatrix(); }),
                    ],
                  ),
              ],
            ],
          ),
        ),

        if (widget.workingCalendarDay != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: TrimixColors.pink.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: TrimixColors.pink.withValues(alpha: 0.4)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Trabajando fecha: ${widget.workingCalendarDay!['label'] ?? widget.workingCalendarDay!['dateKey']}',
                  style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: TrimixColors.pinkDeep),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Guarda los cambios realizados en este día o descártalos para volver.',
                  style: TextStyle(fontSize: 12, color: TrimixColors.inkSoft),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: TrimixColors.ok),
                        onPressed: widget.onSaveFinalWorkingDay == null
                            ? null
                            : () => widget.onSaveFinalWorkingDay!(),
                        icon: const Icon(CupertinoIcons.checkmark_alt_circle_fill, size: 16),
                        label: const Text('Guardar día', style: TextStyle(fontSize: 12.2)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    OutlinedButton(
                      onPressed: widget.onExitWorkingDay,
                      child: const Text('Descartar', style: TextStyle(fontSize: 12, color: TrimixColors.danger)),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],

        const SizedBox(height: 14),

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
                  if (v != null) {
                    setState(() {
                      _schedTime = v;
                      _schedDirty = _schedTime != _savedSchedTime;
                    });
                  }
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
          copyProvider: () => widget.sharedCopyDraft,
          onAppliedWithCopy: (appliedCopy) async {
            if (appliedCopy != null && mounted) {
              widget.onCopyDraftChanged?.call(_deepCloneMap(appliedCopy), true);
            }
            await widget.onRefresh();
          },
          onApplied: widget.onRefresh,
        ),

        TrimixTabChangesBar(
          visible: _schedDirty,
          busy: _schedBusy,
          label: 'Cambios sin aplicar en Publicar',
          onDiscard: _discardPublishChanges,
          onApply: _applyPublishChanges,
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
