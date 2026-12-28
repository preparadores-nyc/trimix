import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class StepTopicsView extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? activeBrand;
  final List<Map<String, dynamic>> contentAngles;
  final Future<void> Function() onRefresh;
  final VoidCallback onBack;
  final VoidCallback onNext;

  const StepTopicsView({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.contentAngles,
    required this.onRefresh,
    required this.onBack,
    required this.onNext,
  });

  @override
  State<StepTopicsView> createState() => _StepTopicsViewState();
}

class _StepTopicsViewState extends State<StepTopicsView> {
  final _customTopicCtrl = TextEditingController();
  final _customPromptCtrl = TextEditingController();

  String _topicMode = 'auto';
  String _customScope = 'all_days';
  Set<String> _selectedAngles = {'detallar_pedido', 'como_solicitar', 'beneficios_diferenciales'};
  bool _busy = false;
  String _msg = '';
  String _loadedBrandId = '';

  @override
  void initState() {
    super.initState();
    _sync(widget.activeBrand);
  }

  @override
  void didUpdateWidget(covariant StepTopicsView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.activeBrand?['id'] != _loadedBrandId) {
      _sync(widget.activeBrand);
    }
  }

  void _sync(Map<String, dynamic>? b) {
    if (b == null) return;
    _loadedBrandId = (b['id'] ?? '').toString();
    _topicMode = b['topicMode'] == 'custom' ? 'custom' : 'auto';
    _customScope = b['customScope'] == 'per_day' ? 'per_day' : 'all_days';
    _customTopicCtrl.text = (b['customTopic'] ?? '').toString();
    _customPromptCtrl.text = (b['contentCustomPrompt'] ?? '').toString();
    final ang = (b['contentAngles'] as List<dynamic>?)?.map((e) => e.toString()).toSet() ?? {};
    if (ang.isNotEmpty) _selectedAngles = ang;
  }

  @override
  void dispose() {
    _customTopicCtrl.dispose();
    _customPromptCtrl.dispose();
    super.dispose();
  }

  Future<void> _autoOrganize() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _busy = true;
      _msg = 'Organizando temas y productos de tus PDFs día por día...';
    });
    try {
      final res = await widget.api.autoOrganizeCalendar(b['id'].toString());
      await widget.onRefresh();
      setState(() => _msg = '¡Listo! ${res['organizedCount'] ?? 0} productos intercalados por tema en tu calendario.');
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _moveProduct(int index, int delta) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final prods = List<dynamic>.from((b['products'] as List<dynamic>?) ?? []);
    final target = index + delta;
    if (target < 0 || target >= prods.length) return;
    final tmp = prods[index];
    prods[index] = prods[target];
    prods[target] = tmp;
    setState(() => _busy = true);
    try {
      await widget.api.saveProductOrder(b['id'].toString(), products: prods, resetStartToday: true);
      await widget.onRefresh();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveStrategy() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'topicMode': _topicMode,
        'customScope': _customScope,
        'customTopic': _customTopicCtrl.text.trim(),
        'contentAngles': _selectedAngles.isNotEmpty ? _selectedAngles.toList() : ['detallar_pedido'],
        'contentCustomPrompt': _customPromptCtrl.text.trim(),
      });
      await widget.onRefresh();
      setState(() => _msg = 'Configuración de temas y enfoque guardada.');
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final prods = (b?['products'] as List<dynamic>?) ?? [];
    final cal = (b?['calendar'] as List<dynamic>?) ?? [];

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        const TrimixSectionHeader(
          kicker: 'Paso 3 de 5',
          title: 'Temas y calendario diario',
          subtitle: 'Elige rotación automática de tus productos/PDFs o define tú exactamente de qué hablar.',
        ),

        // Selector nativo estilo iOS (mutuamente excluyente)
        CupertinoSlidingSegmentedControl<String>(
          groupValue: _topicMode,
          children: const {
            'auto': Padding(
              padding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              child: Text('Automático', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
            ),
            'custom': Padding(
              padding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              child: Text('Yo elijo el tema', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
            ),
          },
          onValueChanged: (v) {
            if (v != null) setState(() => _topicMode = v);
          },
        ),

        const SizedBox(height: 18),

        if (_topicMode == 'auto') ...[
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Calendario temático (14 días)',
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: TrimixColors.ink),
                ),
              ),
              FilledButton.tonalIcon(
                onPressed: (_busy || prods.isEmpty) ? null : _autoOrganize,
                icon: const Icon(CupertinoIcons.calendar_badge_plus, size: 16),
                label: const Text('Organizar PDFs'),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (cal.isEmpty || prods.isEmpty)
            const Text(
              'Sube un PDF o analiza tu página en el Paso 2 para generar el calendario automático.',
              style: TextStyle(fontSize: 13, color: TrimixColors.muted),
            )
          else
            SizedBox(
              height: 124,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: cal.length > 14 ? 14 : cal.length,
                separatorBuilder: (_, __) => const SizedBox(width: 10),
                itemBuilder: (_, i) {
                  final day = cal[i] as Map<String, dynamic>;
                  final isToday = day['isToday'] == true;
                  final prod = day['product'] as Map<String, dynamic>?;
                  final theme = (day['themeLabel'] ?? '').toString();
                  final angle = (day['recommendedAngleLabel'] ?? '').toString();
                  return Container(
                    width: 178,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: isToday ? TrimixColors.pink.withValues(alpha: 0.08) : TrimixColors.surface,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: isToday ? TrimixColors.pink : TrimixColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              isToday ? 'HOY · ${day['dayLabel']}' : '${day['weekday']} · ${day['dayLabel']}',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: isToday ? TrimixColors.pinkDeep : TrimixColors.muted,
                              ),
                            ),
                            const Spacer(),
                            Text(
                              (day['scheduledTime'] ?? '11:00').toString(),
                              style: const TextStyle(fontSize: 10.5, color: TrimixColors.muted),
                            ),
                          ],
                        ),
                        if (theme.isNotEmpty) ...[
                          const SizedBox(height: 5),
                          Text(
                            theme,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: TrimixColors.pink),
                          ),
                        ],
                        const SizedBox(height: 4),
                        Expanded(
                          child: Text(
                            formatProductWithPrice(prod),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: TrimixColors.ink),
                          ),
                        ),
                        if (angle.isNotEmpty)
                          Text(
                            angle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 10, color: TrimixColors.muted, fontWeight: FontWeight.w600),
                          ),
                      ],
                    ),
                  );
                },
              ),
            ),

          if (prods.isNotEmpty) ...[
            const SizedBox(height: 18),
            const Text(
              'Orden diario de productos',
              style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800, color: TrimixColors.ink),
            ),
            const SizedBox(height: 6),
            ...List.generate(prods.length > 8 ? 8 : prods.length, (i) {
              final p = prods[i] as Map<String, dynamic>;
              return ListTile(
                contentPadding: EdgeInsets.zero,
                leading: CircleAvatar(
                  radius: 14,
                  backgroundColor: i == 0 ? TrimixColors.pink : TrimixColors.tint,
                  child: Text(
                    '${i + 1}',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: i == 0 ? Colors.white : TrimixColors.ink,
                    ),
                  ),
                ),
                title: Text(
                  (p['name'] ?? '').toString(),
                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                subtitle: Text(
                  [
                    if ((p['price'] ?? '').toString().isNotEmpty) p['price'].toString(),
                    if ((p['category'] ?? '').toString().isNotEmpty) p['category'].toString(),
                  ].join(' · '),
                  style: const TextStyle(fontSize: 12),
                ),
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IconButton(
                      icon: const Icon(Icons.arrow_upward_rounded, size: 18),
                      onPressed: (i == 0 || _busy) ? null : () => _moveProduct(i, -1),
                    ),
                    IconButton(
                      icon: const Icon(Icons.arrow_downward_rounded, size: 18),
                      onPressed: (i == prods.length - 1 || _busy) ? null : () => _moveProduct(i, 1),
                    ),
                  ],
                ),
              );
            }),
          ],
        ] else ...[
          TextField(
            controller: _customTopicCtrl,
            decoration: const InputDecoration(
              labelText: 'Tema o producto + precio para tus flyers',
              hintText: 'Ej: Certificado de Antecedentes — \$10.000 · Entrega en 2 min',
            ),
          ),
          if (prods.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: prods.take(8).map((raw) {
                final p = raw as Map<String, dynamic>;
                final label = formatProductWithPrice(p);
                return ActionChip(
                  label: Text(label, style: const TextStyle(fontSize: 12)),
                  onPressed: () => setState(() => _customTopicCtrl.text = label),
                );
              }).toList(),
            ),
          ],
        ],

        const SizedBox(height: 20),
        const Divider(height: 1, color: TrimixColors.border),
        const SizedBox(height: 16),

        // Enfoque del contenido (multi-selección)
        const Text(
          'Enfoque del contenido',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: TrimixColors.ink),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: widget.contentAngles.map((ang) {
            final id = ang['id'].toString();
            final sel = _selectedAngles.contains(id);
            return FilterChip(
              selected: sel,
              selectedColor: TrimixColors.pink.withValues(alpha: 0.15),
              checkmarkColor: TrimixColors.pinkDeep,
              label: Text(
                (ang['label'] ?? id).toString(),
                style: TextStyle(
                  fontSize: 12.5,
                  fontWeight: sel ? FontWeight.w700 : FontWeight.w500,
                ),
              ),
              onSelected: (v) {
                setState(() {
                  if (v) {
                    _selectedAngles.add(id);
                  } else if (_selectedAngles.length > 1) {
                    _selectedAngles.remove(id);
                  }
                });
              },
            );
          }).toList(),
        ),

        const SizedBox(height: 14),
        TextField(
          controller: _customPromptCtrl,
          maxLines: 2,
          decoration: const InputDecoration(
            labelText: 'Indicaciones adicionales (opcional)',
            hintText: 'Ej: Sin dinero por adelantado y entrega en menos de 2 minutos...',
          ),
        ),
        const SizedBox(height: 14),
        TrimixGradientButton(
          label: 'Guardar temas y enfoque',
          icon: CupertinoIcons.checkmark_alt,
          loading: _busy,
          onPressed: _saveStrategy,
        ),

        if (_msg.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(_msg, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep)),
        ],

        TrimixStepNavBar(
          onBack: widget.onBack,
          nextLabel: 'Siguiente: Diseño',
          onNext: widget.onNext,
        ),
      ],
    );
  }
}
