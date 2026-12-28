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

  // Editor opcional de textos antes de generar (3 Historias + Feed + Reel + Descripción)
  bool _copyExpanded = false;
  bool _copyLoading = false;
  bool _copyDirty = false;
  String _copyTab = 'story1';
  String _copyStatus = '';
  int _copyRevision = 0;
  Map<String, dynamic>? _copyDraft;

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
    _schedTime = (sc['time'] ?? '11:00').toString();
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

  Future<void> _loadCopyDraft({bool resetDirty = true}) async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _copyLoading = true;
      _copyStatus = 'Cargando textos sugeridos para tus flyers y Video Reel...';
    });
    try {
      final res = await widget.api.previewBatchCopy(brandId: b['id'].toString());
      final raw = res['draft'];
      if (raw is Map && mounted) {
        final normalized = _deepCloneMap(raw);
        final prodName = (normalized['featuredProduct']?['name'] ?? 'tu tema actual').toString();
        setState(() {
          _copyDraft = normalized;
          if (resetDirty) _copyDirty = false;
          _copyRevision += 1;
          _copyStatus = 'Textos cargados para "$prodName". Edita solo lo que quieras cambiar (opcional).';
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
    const tabs = <Map<String, String>>[
      {'id': 'story1', 'label': 'Historia 1'},
      {'id': 'story2', 'label': 'Historia 2'},
      {'id': 'story3', 'label': 'Historia 3'},
      {'id': 'feed', 'label': 'Flyer Feed'},
      {'id': 'reel', 'label': 'Video Reel'},
      {'id': 'caption', 'label': 'Descripción'},
    ];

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
                              label: _copyDirty ? 'Editado' : 'Opcional',
                              color: _copyDirty ? TrimixColors.ok : TrimixColors.pinkDeep,
                            ),
                          ],
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          '3 Historias, Flyer Feed, Video Reel y descripción',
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
      int maxLines = 1,
    }) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 10),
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
      );
    }

    Widget flyerEditor(Map<String, dynamic> slot) {
      final cards = (slot['cards'] as List<dynamic>?) ?? [];
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          textInput(
            keyId: 'tag',
            label: 'Etiqueta superior',
            initialValue: (slot['tag'] ?? '').toString(),
            onChanged: (v) => slot['tag'] = v,
          ),
          textInput(
            keyId: 'headline',
            label: 'Título principal',
            initialValue: (slot['headline'] ?? '').toString(),
            onChanged: (v) => slot['headline'] = v,
          ),
          textInput(
            keyId: 'accent',
            label: 'Subtítulo / Acento destacado',
            initialValue: (slot['accent'] ?? '').toString(),
            onChanged: (v) => slot['accent'] = v,
          ),
          textInput(
            keyId: 'detail',
            label: 'Texto descriptivo del flyer',
            initialValue: (slot['detailDescription'] ?? '').toString(),
            maxLines: 2,
            onChanged: (v) => slot['detailDescription'] = v,
          ),
          textInput(
            keyId: 'cta',
            label: 'Botón / CTA',
            initialValue: (slot['ctaLabel'] ?? '').toString(),
            onChanged: (v) => slot['ctaLabel'] = v,
          ),
          if (cards.isNotEmpty) ...[
            const Padding(
              padding: EdgeInsets.only(top: 4, bottom: 8),
              child: Text(
                'Puntos destacados',
                style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: TrimixColors.inkSoft),
              ),
            ),
            for (var i = 0; i < cards.length; i++)
              if (cards[i] is Map<String, dynamic>) ...[
                textInput(
                  keyId: 'c_t_$i',
                  label: 'Punto ${i + 1} · Título',
                  initialValue: (cards[i]['title'] ?? '').toString(),
                  onChanged: (v) => (cards[i] as Map<String, dynamic>)['title'] = v,
                ),
                textInput(
                  keyId: 'c_d_$i',
                  label: 'Punto ${i + 1} · Detalle',
                  initialValue: (cards[i]['desc'] ?? '').toString(),
                  onChanged: (v) => (cards[i] as Map<String, dynamic>)['desc'] = v,
                ),
              ],
          ],
        ],
      );
    }

    if (_copyTab == 'story1' || _copyTab == 'story2' || _copyTab == 'story3') {
      final idx = int.parse(_copyTab.replaceAll('story', '')) - 1;
      final stories = (draft['stories'] as List<dynamic>?) ?? [];
      if (idx < stories.length && stories[idx] is Map<String, dynamic>) {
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
      for (final raw in (manifest['stories'] as List<dynamic>?) ?? []) {
        final s = raw as Map<String, dynamic>;
        mediaItems.add({
          'type': 'image',
          'badge': 'Historia ${s['index']}/3',
          'title': (s['title'] ?? 'Historia 9:16').toString(),
          'url': widget.api.resolveUrl('/api/batches/$jobId/${s['fileName']}'),
        });
      }
      if (manifest['feedFlyer'] is Map) {
        final f = manifest['feedFlyer'] as Map<String, dynamic>;
        mediaItems.add({
          'type': 'image',
          'badge': 'Feed 4:5',
          'title': (f['title'] ?? 'Flyer Feed').toString(),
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
                initialValue: const ['09:00', '10:00', '11:00', '12:00', '15:00', '18:00', '20:00'].contains(_schedTime)
                    ? _schedTime
                    : '11:00',
                decoration: const InputDecoration(labelText: 'Hora diaria (Chile)'),
                items: const ['09:00', '10:00', '11:00', '12:00', '15:00', '18:00', '20:00']
                    .map((h) => DropdownMenuItem(value: h, child: Text('$h hrs', style: const TextStyle(fontSize: 14))))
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
