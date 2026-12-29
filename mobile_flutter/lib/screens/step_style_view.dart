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
  String _reelStyle = 'flyer_sync';
  String _reelPace = 'balanced';
  String _reelAudio = 'music_sfx';
  bool _reelCaptions = true;
  bool _busy = false;
  String _msg = '';
  String _loadedBrandId = '';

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
    final rc = (b['reelConfig'] as Map<String, dynamic>?) ?? {};
    _reelStyle = (rc['style'] ?? 'flyer_sync').toString();
    _reelPace = (rc['pace'] ?? 'balanced').toString();
    _reelAudio = (rc['audioMode'] ?? 'music_sfx').toString();
    _reelCaptions = rc['showCaptions'] != false;
    _reelPromptCtrl.text = (rc['prompt'] ?? '').toString();
  }

  @override
  void dispose() {
    _reelPromptCtrl.dispose();
    _customTplNameCtrl.dispose();
    super.dispose();
  }

  Future<void> _selectTemplate(String tplId) async {
    final b = widget.activeBrand;
    if (b == null) return;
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

  Future<void> _uploadCustomTemplate() async {
    final b = widget.activeBrand;
    if (b == null) return;
    final res = await FilePicker.platform.pickFiles(type: FileType.image, withData: true);
    if (res == null || res.files.isEmpty || res.files.first.bytes == null) return;
    setState(() {
      _busy = true;
      _msg = 'Convirtiendo tu diseño al motor profesional Trimix (paleta y miniatura HD)...';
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
        _msg = '"$name" convertido al motor Pro y listo para usar.';
      });
      await widget.onRefresh();
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveReelConfig([String? overrideStyle]) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final styleToSave = overrideStyle ?? _reelStyle;
    setState(() {
      _reelStyle = styleToSave;
      _busy = true;
    });
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'reelConfig': {
          'style': styleToSave,
          'prompt': _reelPromptCtrl.text.trim(),
          'pace': _reelPace,
          'audioMode': _reelAudio,
          'showCaptions': _reelCaptions,
        },
      });
      await widget.onRefresh();
      setState(() => _msg = 'Estilo de Video Reel y prompt guardados para esta página.');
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
          subtitle: 'Desliza hacia los lados para elegir tu plantilla de flyer y personaliza el estilo de tu Video Reel.',
        ),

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
                final isSel = id == activeTplId;
                final thumbUrl = widget.api.resolveUrl((t['thumbFeedUrl'] ?? '').toString());
                final previewUrl = widget.api.resolveUrl(
                  '/api/templates/${Uri.encodeComponent(id)}/preview?format=feed&brandId=${Uri.encodeComponent((b?['id'] ?? '').toString())}',
                );
                return Container(
                  width: 210,
                  decoration: BoxDecoration(
                    color: TrimixColors.surface,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: isSel ? TrimixColors.pink : TrimixColors.border,
                      width: isSel ? 2.2 : 1,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: isSel
                            ? TrimixColors.pink.withValues(alpha: 0.16)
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
                                  color: isSel ? TrimixColors.pink : Colors.black.withValues(alpha: 0.72),
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  isSel ? 'Activa' : (t['badge'] ?? 'PRO').toString(),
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
                            Text(
                              (t['name'] ?? 'Plantilla').toString(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                Expanded(
                                  child: FilledButton(
                                    style: FilledButton.styleFrom(
                                      backgroundColor: isSel ? TrimixColors.pink : TrimixColors.ink,
                                      padding: const EdgeInsets.symmetric(vertical: 8),
                                      minimumSize: const Size(0, 34),
                                    ),
                                    onPressed: _busy ? null : () => _selectTemplate(id),
                                    child: Text(isSel ? 'Elegida' : 'Usar', style: const TextStyle(fontSize: 12.5)),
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
        ExpansionTile(
          tilePadding: EdgeInsets.zero,
          title: const Text(
            'Subir mi propia plantilla (conversión Pro)',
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

        // Personalización independiente del Video Reel (7 estilos incl. Animación 3D Pixar)
        const Text(
          'Estilo del Video Reel',
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: TrimixColors.ink),
        ),
        const SizedBox(height: 4),
        const Text(
          'Elige un estilo independiente de tu flyer (ej. Animación 3D o 2D) y escribe qué quieres mostrar.',
          style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
        ),
        const SizedBox(height: 12),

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
              final isSel = id == _reelStyle;
              return GestureDetector(
                onTap: _busy ? null : () => _saveReelConfig(id),
                child: Container(
                  width: 215,
                  padding: const EdgeInsets.all(13),
                  decoration: BoxDecoration(
                    color: isSel ? TrimixColors.pink.withValues(alpha: 0.09) : TrimixColors.surface,
                    borderRadius: BorderRadius.circular(15),
                    border: Border.all(
                      color: isSel ? TrimixColors.pink : TrimixColors.border,
                      width: isSel ? 2 : 1,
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
                            label: isSel ? 'Activo' : (st['badge'] ?? 'Reel').toString(),
                            color: isSel ? TrimixColors.ok : TrimixColors.pink,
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
            labelText: 'Prompt libre para tu Video Reel (opcional)',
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
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _reelPace,
                decoration: const InputDecoration(labelText: 'Ritmo'),
                items: const [
                  DropdownMenuItem(value: 'energetic', child: Text('Energético · 10.5s')),
                  DropdownMenuItem(value: 'balanced', child: Text('Equilibrado · 12s')),
                  DropdownMenuItem(value: 'cinematic', child: Text('Cine · 14s')),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _reelPace = v);
                },
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _reelAudio,
                decoration: const InputDecoration(labelText: 'Audio'),
                items: const [
                  DropdownMenuItem(value: 'music_sfx', child: Text('Música + SFX')),
                  DropdownMenuItem(value: 'music_soft', child: Text('Música suave')),
                  DropdownMenuItem(value: 'silent', child: Text('Sin audio')),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _reelAudio = v);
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
