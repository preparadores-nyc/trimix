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
  final _reelPromptCtrl = TextEditingController();
  final _customTplNameCtrl = TextEditingController();

  String _activeCat = 'all';
  bool _tplRotEnabled = false;
  List<String> _tplRotIds = [];
  String _logoVariant = 'auto';
  double _logoScale = 1.0;
  double _fontScale = 1.0;
  double _sizeTitle = 1.0;
  double _sizeAccent = 1.0;
  double _sizeDetail = 1.0;
  double _sizePoints = 1.0;
  double _sizeCta = 1.0;
  String _colorVarMode = 'original';
  String _colorVarFreq = 'per_piece';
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
    _fontScale = ((fsc['fontScale'] is num) ? (fsc['fontScale'] as num).toDouble() : 1.0).clamp(0.75, 1.45);
    final ts = (fsc['textSizes'] as Map<String, dynamic>?) ?? {};
    double parseTs(dynamic raw) => ((raw is num) ? raw.toDouble() : 1.0).clamp(0.70, 1.60);
    _sizeTitle = parseTs(ts['title']);
    _sizeAccent = parseTs(ts['accent']);
    _sizeDetail = parseTs(ts['detail']);
    _sizePoints = parseTs(ts['points']);
    _sizeCta = parseTs(ts['cta']);
    final cv = (fsc['colorVariation'] as Map<String, dynamic>?) ?? {};
    _colorVarMode = (cv['mode'] == 'random') ? 'random' : 'original';
    _colorVarFreq = (cv['frequency'] == 'daily') ? 'daily' : 'per_piece';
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
  }

  @override
  void dispose() {
    _tplWaitTimer?.cancel();
    _reelPromptCtrl.dispose();
    _customTplNameCtrl.dispose();
    super.dispose();
  }

  Future<void> _saveFlyerStyleConfig() async {
    final b = widget.activeBrand;
    if (b == null) return;
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'flyerStyleConfig': {
          'logoVariant': _logoVariant,
          'logoScale': double.parse(_logoScale.toStringAsFixed(2)),
          'fontScale': double.parse(_fontScale.toStringAsFixed(2)),
          'textSizes': {
            'title': double.parse(_sizeTitle.toStringAsFixed(2)),
            'accent': double.parse(_sizeAccent.toStringAsFixed(2)),
            'detail': double.parse(_sizeDetail.toStringAsFixed(2)),
            'points': double.parse(_sizePoints.toStringAsFixed(2)),
            'cta': double.parse(_sizeCta.toStringAsFixed(2)),
          },
          'colorVariation': {
            'mode': _colorVarMode,
            'frequency': _colorVarFreq,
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
        },
      });
      await widget.onRefresh();
      setState(() {
        _msg = rotEnabled
            ? 'Reel Rotativo guardado (${rotStyles.isEmpty ? widget.reelStyles.length : rotStyles.length} estilos · ${_reelDuration}s) para esta página.'
            : 'Estilo de Video Reel (${_reelDuration}s) y música guardados para esta página.';
      });
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final activeTplId = (b?['storyTemplateId'] ?? 'glass-pink').toString();
    final filtered = _activeCat == 'all'
        ? widget.templates
        : widget.templates.where((t) => t['category'] == _activeCat).toList();

    final tabs = [
      {'id': 'all', 'name': 'Todas', 'count': widget.templates.length},
      ...widget.templateCategories,
    ];

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        const TrimixSectionHeader(
          kicker: 'Paso 4 de 5',
          title: 'Plantilla y estilo de Reel',
          subtitle: 'Elige una plantilla fija o activa Flyer Rotativo y Reel Rotativo para cambiar automáticamente cada día.',
        ),

        // Modo Flyer Rotativo diario (por página)
        Material(
          color: _tplRotEnabled ? TrimixColors.pink.withValues(alpha: 0.08) : TrimixColors.tint,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
            side: BorderSide(
              color: _tplRotEnabled ? TrimixColors.pink.withValues(alpha: 0.35) : TrimixColors.border,
            ),
          ),
          clipBehavior: Clip.antiAlias,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  activeTrackColor: TrimixColors.pink,
                  title: const Text('Flyer Rotativo diario', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600)),
                  subtitle: Text(
                    _tplRotEnabled
                        ? (_tplRotIds.isEmpty
                            ? 'Rotando entre las ${widget.templates.length} plantillas. Toca abajo para elegir cuáles.'
                            : 'Rotando 1 distinta cada día entre ${_tplRotIds.length} elegidas.')
                        : 'Actívalo para usar una plantilla distinta cada día.',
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
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Wrap(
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
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),

        // Categorías horizontales
        SizedBox(
          height: 40,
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

        // Galería horizontal deslizable de plantillas (carrusel nativo)
        if (filtered.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 20),
            child: Text(
              'Aún no tienes plantillas en esta categoría. Sube una imagen abajo para convertirla automáticamente.',
              style: TextStyle(fontSize: 13, color: TrimixColors.muted),
            ),
          )
        else
          SizedBox(
            height: 332,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              itemCount: filtered.length,
              separatorBuilder: (_, __) => const SizedBox(width: 14),
              itemBuilder: (_, idx) {
                final t = filtered[idx];
                final id = t['id'].toString();
                final isSel = !_tplRotEnabled && id == activeTplId;
                final inRot = _tplRotEnabled && _tplRotIds.contains(id);
                final rotPos = inRot ? (_tplRotIds.indexOf(id) + 1) : 0;
                final isHighlighted = isSel || inRot;
                final highlightColor = inRot ? const Color(0xFF7C3AED) : TrimixColors.pink;
                final thumbUrl = widget.api.resolveUrl((t['thumbFeedUrl'] ?? '').toString());
                final previewUrl = widget.api.buildTemplatePreviewUrl(id, (b?['id'] ?? '').toString());
                final isCustom = t['isCustom'] == true;
                return Container(
                  width: 210,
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
                        blurRadius: 14,
                        offset: const Offset(0, 6),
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
                                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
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
                            Row(
                              children: [
                                Expanded(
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
                                const SizedBox(width: 6),
                                IconButton(
                                  tooltip: 'Ver en vivo',
                                  constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                                  padding: EdgeInsets.zero,
                                  icon: const Icon(CupertinoIcons.eye, size: 18),
                                  onPressed: () => launchUrl(Uri.parse(previewUrl), mode: LaunchMode.externalApplication),
                                ),
                              ],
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

        const SizedBox(height: 14),
        // Personalización completa del Flyer (logo Light/Dark, tamaño de logo y tamaño de letra)
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: TrimixColors.tint,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: TrimixColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Personalizar Flyer', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: TrimixColors.ink)),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _logoVariant,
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
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: Text('Tamaño del logo: ${(_logoScale * 100).round()}%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                  ),
                ],
              ),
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
                        _sizeTitle = 1.0;
                        _sizeAccent = 1.0;
                        _sizeDetail = 1.0;
                        _sizePoints = 1.0;
                        _sizeCta = 1.0;
                      });
                      _saveFlyerStyleConfig();
                    },
                    child: const Text('Restablecer', style: TextStyle(fontSize: 11.5)),
                  ),
                ],
              ),
              Slider(
                value: _fontScale,
                min: 0.75,
                max: 1.45,
                divisions: 14,
                activeColor: TrimixColors.pink,
                onChanged: (v) => setState(() => _fontScale = v),
                onChangeEnd: (_) => _saveFlyerStyleConfig(),
              ),
              const Divider(height: 16, color: TrimixColors.border),
              const Text(
                'Tamaños por tipo de texto (acorde a la plantilla)',
                style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: TrimixColors.ink),
              ),
              const SizedBox(height: 4),
              for (final item in <Map<String, dynamic>>[
                {'label': 'Titular principal', 'val': _sizeTitle, 'set': (double v) => _sizeTitle = v},
                {'label': 'Subtítulo / Precio', 'val': _sizeAccent, 'set': (double v) => _sizeAccent = v},
                {'label': 'Descripción / Cuerpo', 'val': _sizeDetail, 'set': (double v) => _sizeDetail = v},
                {'label': 'Puntos destacados', 'val': _sizePoints, 'set': (double v) => _sizePoints = v},
                {'label': 'Botón CTA / Pie', 'val': _sizeCta, 'set': (double v) => _sizeCta = v},
              ]) ...[
                Text(
                  '${item['label']}: ${((item['val'] as double) * 100).round()}%',
                  style: const TextStyle(fontSize: 12, color: TrimixColors.inkSoft),
                ),
                Slider(
                  value: item['val'] as double,
                  min: 0.70,
                  max: 1.60,
                  divisions: 18,
                  activeColor: TrimixColors.violet,
                  onChanged: (v) => setState(() => (item['set'] as void Function(double))(v)),
                  onChangeEnd: (_) => _saveFlyerStyleConfig(),
                ),
              ],
              const Divider(height: 20, color: TrimixColors.border),
              const Text(
                'Paleta de color profesional (Original vs. Aleatoria)',
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: TrimixColors.ink),
              ),
              const SizedBox(height: 4),
              const Text(
                'Adapta degradados, luces y acentos a cada diseño sin alterar tu logo ni tus fotos de producto.',
                style: TextStyle(fontSize: 11.5, color: TrimixColors.muted),
              ),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                initialValue: _colorVarMode,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Modo de color'),
                items: const [
                  DropdownMenuItem(value: 'original', child: Text('Colores originales de la plantilla')),
                  DropdownMenuItem(value: 'random', child: Text('Paletas de color aleatorias (profesionales)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _colorVarMode = v);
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
                    DropdownMenuItem(value: 'per_piece', child: Text('Diferente en cada Historia, Post y Reel del día')),
                    DropdownMenuItem(value: 'daily', child: Text('Cambiar 1 vez al día (mismo color todo el día)')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _colorVarFreq = v);
                      _saveFlyerStyleConfig();
                    }
                  },
                ),
                Material(
                  color: Colors.transparent,
                  child: SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    activeTrackColor: TrimixColors.pink,
                    title: const Text('Adaptar también la paleta del Video Reel', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                    value: _colorApplyReel,
                    onChanged: (v) {
                      setState(() => _colorApplyReel = v);
                      _saveFlyerStyleConfig();
                    },
                  ),
                ),
              ],
              const Divider(height: 20, color: TrimixColors.border),
              const Text(
                'Foto de producto predeterminada en el flyer',
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: TrimixColors.ink),
              ),
              const SizedBox(height: 8),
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
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                initialValue: _prodImgPos,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Posición predeterminada'),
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
              const SizedBox(height: 8),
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

        const SizedBox(height: 10),
        ExpansionTile(
          tilePadding: EdgeInsets.zero,
          title: const Text(
            'Subir a Mis Plantillas (conversión 1-a-1 editable)',
            style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500, color: TrimixColors.ink),
          ),
          children: [
            TextField(
              controller: _customTplNameCtrl,
              decoration: const InputDecoration(
                labelText: 'Nombre de tu plantilla',
                hintText: 'Ej: Mi estilo propio',
              ),
            ),
            const SizedBox(height: 10),
            Align(
              alignment: Alignment.centerLeft,
              child: FilledButton.tonalIcon(
                onPressed: _busy ? null : _uploadCustomTemplate,
                icon: const Icon(CupertinoIcons.cloud_upload, size: 17),
                label: const Text('Elegir imagen y convertir'),
              ),
            ),
            const SizedBox(height: 8),
          ],
        ),

        const Divider(height: 24, color: TrimixColors.border),

        // Personalización independiente del Video Reel (7 estilos + Reel Rotativo diario)
        const Text(
          'Estilo del Video Reel',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: TrimixColors.ink),
        ),
        const SizedBox(height: 4),
        const Text(
          'Elige un estilo fijo o activa Reel Rotativo para alternar automáticamente entre tus estilos favoritos cada día.',
          style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
        ),
        const SizedBox(height: 10),

        Material(
          color: _reelRotEnabled ? const Color(0xFF7C3AED).withValues(alpha: 0.08) : TrimixColors.tint,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
            side: BorderSide(
              color: _reelRotEnabled ? const Color(0xFF7C3AED).withValues(alpha: 0.35) : TrimixColors.border,
            ),
          ),
          clipBehavior: Clip.antiAlias,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  activeTrackColor: const Color(0xFF7C3AED),
                  title: const Text('Reel Rotativo diario', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600)),
                  subtitle: Text(
                    _reelRotEnabled
                        ? (_reelRotStyles.isEmpty
                            ? 'Rotando entre los ${widget.reelStyles.length} estilos. Toca abajo para elegir cuáles.'
                            : 'Rotando 1 estilo distinto cada día entre ${_reelRotStyles.length} elegidos.')
                        : 'Actívalo para variar el estilo de tu Video Reel cada día.',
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
                    padding: const EdgeInsets.only(bottom: 6),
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
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        if (!_reelRotEnabled && widget.reelStyles.isNotEmpty) ...[
          DropdownButtonFormField<String>(
            initialValue: widget.reelStyles.any((s) => s['id'].toString() == _reelStyle)
                ? _reelStyle
                : widget.reelStyles.first['id'].toString(),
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
          height: 134,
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
                  width: 215,
                  padding: const EdgeInsets.all(13),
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
                              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                            ),
                          ),
                          const SizedBox(width: 4),
                          TrimixStatusChip(
                            label: _reelRotEnabled
                                ? (inRot ? 'Rot #${_reelRotStyles.indexOf(id) + 1}' : '+ Incluir')
                                : (isSel ? 'Activo' : (st['badge'] ?? 'Reel').toString()),
                            color: isOn ? TrimixColors.ok : TrimixColors.pink,
                          ),
                        ],
                      ),
                      const SizedBox(height: 7),
                      Expanded(
                        child: Text(
                          (st['desc'] ?? '').toString(),
                          maxLines: 4,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted, height: 1.35),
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
        TextField(
          controller: _reelPromptCtrl,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: 'Prompt del Video Reel (Prioridad #1 sobre el estilo)',
            hintText: 'Ej: Historia 3D explicando en 3 pasos cómo pedir online sin dinero por adelantado...',
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            _presetChip('Historia 3D inspiradora',
                'Historia emotiva en animación 3D donde se abren nuevas puertas hacia una solución rápida, confiable y sin cobros por adelantado.'),
            _presetChip('Explicación en 3 pasos',
                'Explica en 3 pasos simples cómo solicitar el servicio desde el celular sin filas ni demoras.'),
            _presetChip('Problema → Solución',
                'Muestra el problema común de esperar horas y cómo entregamos todo rápido y sin pago adelantado.'),
          ],
        ),

        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          initialValue: _reelDuration,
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
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _reelPace,
                decoration: const InputDecoration(labelText: 'Ritmo visual'),
                items: const [
                  DropdownMenuItem(value: 'energetic', child: Text('Energético')),
                  DropdownMenuItem(value: 'balanced', child: Text('Equilibrado')),
                  DropdownMenuItem(value: 'cinematic', child: Text('Cine')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() => _reelPace = v);
                    _saveReelConfig();
                  }
                },
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: DropdownButtonFormField<String>(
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
            ),
          ],
        ),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('Subtítulos cinéticos palabra por palabra', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500)),
          value: _reelCaptions,
          onChanged: (v) => setState(() => _reelCaptions = v),
        ),
        const SizedBox(height: 6),
        OutlinedButton.icon(
          onPressed: _busy ? null : () => _saveReelConfig(),
          icon: const Icon(CupertinoIcons.checkmark_alt, size: 17),
          label: const Text('Guardar estilo de Reel'),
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
