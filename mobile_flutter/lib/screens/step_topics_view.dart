import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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
  int _dailyStoriesCount = 1;
  Set<String> _selectedAngles = {'detallar_pedido', 'como_solicitar', 'beneficios_diferenciales'};
  List<Map<String, dynamic>> _orderedProducts = [];
  bool _busy = false;
  bool _savingOrder = false;
  String _msg = '';
  String _loadedBrandId = '';
  String _productsSignature = '';

  @override
  void initState() {
    super.initState();
    _sync(widget.activeBrand);
  }

  @override
  void didUpdateWidget(covariant StepTopicsView oldWidget) {
    super.didUpdateWidget(oldWidget);
    final b = widget.activeBrand;
    final nextSig = _computeProductsSignature(b);
    if (b?['id'] != _loadedBrandId) {
      _sync(b);
    } else if (!_savingOrder && nextSig != _productsSignature) {
      _syncProducts(b);
    }
  }

  String _computeProductsSignature(Map<String, dynamic>? b) {
    final list = (b?['products'] as List<dynamic>?) ?? [];
    return list.map((e) => e is Map ? '${e['id'] ?? ''}:${e['name'] ?? ''}' : e.toString()).join('|');
  }

  void _syncProducts(Map<String, dynamic>? b) {
    final raw = (b?['products'] as List<dynamic>?) ?? [];
    _orderedProducts = raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    _productsSignature = _computeProductsSignature(b);
  }

  void _sync(Map<String, dynamic>? b) {
    if (b == null) return;
    _loadedBrandId = (b['id'] ?? '').toString();
    _topicMode = b['topicMode'] == 'custom' ? 'custom' : 'auto';
    _customScope = b['customScope'] == 'per_day' ? 'per_day' : 'all_days';
    final rawCnt = (b['dailyStoriesProductCount'] is num) ? (b['dailyStoriesProductCount'] as num).round() : 1;
    _dailyStoriesCount = rawCnt.clamp(1, 20);
    _customTopicCtrl.text = (b['customTopic'] ?? '').toString();
    _customPromptCtrl.text = (b['contentCustomPrompt'] ?? '').toString();
    final ang = (b['contentAngles'] as List<dynamic>?)?.map((e) => e.toString()).toSet() ?? {};
    if (ang.isNotEmpty) _selectedAngles = ang;
    _syncProducts(b);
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
      if (mounted) {
        setState(() => _msg = '¡Listo! ${res['organizedCount'] ?? 0} productos intercalados por tema en tu calendario.');
      }
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _onReorderProducts(int oldIndex, int newIndex) async {
    final b = widget.activeBrand;
    if (b == null || _orderedProducts.isEmpty) return;
    if (newIndex > oldIndex) newIndex -= 1;
    if (oldIndex == newIndex || oldIndex < 0 || newIndex < 0) return;

    HapticFeedback.mediumImpact();
    final prevOrder = List<Map<String, dynamic>>.from(_orderedProducts);
    setState(() {
      final moved = _orderedProducts.removeAt(oldIndex);
      _orderedProducts.insert(newIndex, moved);
      _savingOrder = true;
      _msg = 'Guardando nuevo orden diario...';
    });

    try {
      await widget.api.saveProductOrder(
        b['id'].toString(),
        products: _orderedProducts,
        resetStartToday: true,
      );
      _productsSignature = _orderedProducts.map((e) => '${e['id'] ?? ''}:${e['name'] ?? ''}').join('|');
      await widget.onRefresh();
      if (mounted) {
        setState(() => _msg = 'Orden diario actualizado (Día 1 empieza hoy).');
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _orderedProducts = prevOrder;
          _msg = 'No se pudo guardar el orden: $e';
        });
      }
    } finally {
      if (mounted) setState(() => _savingOrder = false);
    }
  }

  Future<void> _deleteProductById(String prodId, {int fallbackIndex = -1}) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final next = List<Map<String, dynamic>>.from(_orderedProducts);
    int idx = next.indexWhere((e) => (e['id'] ?? '').toString() == prodId && prodId.isNotEmpty);
    if (idx < 0) idx = fallbackIndex;
    if (idx < 0 || idx >= next.length) return;
    next.removeAt(idx);
    setState(() {
      _orderedProducts = next;
      _savingOrder = true;
      _msg = 'Eliminando producto del orden diario y calendario...';
    });
    try {
      await widget.api.saveProductOrder(b['id'].toString(), products: next);
      _productsSignature = next.map((e) => '${e['id'] ?? ''}:${e['name'] ?? ''}').join('|');
      await widget.onRefresh();
      if (mounted) setState(() => _msg = 'Producto eliminado del orden diario y calendario.');
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _savingOrder = false);
    }
  }

  Future<void> _editProductDialog(Map<String, dynamic> prod) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final nameCtrl = TextEditingController(text: (prod['name'] ?? '').toString());
    final priceCtrl = TextEditingController(text: (prod['price'] ?? '').toString());
    final descCtrl = TextEditingController(text: (prod['description'] ?? prod['summary'] ?? '').toString());
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Editar producto o tema'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Nombre')),
              const SizedBox(height: 10),
              TextField(controller: priceCtrl, decoration: const InputDecoration(labelText: 'Precio (opcional)')),
              const SizedBox(height: 10),
              TextField(controller: descCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Descripción')),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
        ],
      ),
    );
    if (ok != true || nameCtrl.text.trim().isEmpty) return;
    final pid = (prod['id'] ?? '').toString();
    final next = List<Map<String, dynamic>>.from(_orderedProducts);
    final idx = next.indexWhere((e) => (e['id'] ?? '').toString() == pid);
    if (idx < 0) return;
    next[idx] = {
      ...next[idx],
      'name': nameCtrl.text.trim(),
      'price': priceCtrl.text.trim(),
      'description': descCtrl.text.trim(),
      'summary': descCtrl.text.trim(),
    };
    setState(() {
      _orderedProducts = next;
      _savingOrder = true;
    });
    try {
      await widget.api.saveProductOrder(b['id'].toString(), products: next);
      _productsSignature = next.map((e) => '${e['id'] ?? ''}:${e['name'] ?? ''}').join('|');
      await widget.onRefresh();
      if (mounted) setState(() => _msg = 'Producto actualizado en el calendario.');
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _savingOrder = false);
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
        'dailyStoriesProductCount': _dailyStoriesCount,
        'customScope': _customScope,
        'customTopic': _customTopicCtrl.text.trim(),
        'contentAngles': _selectedAngles.isNotEmpty ? _selectedAngles.toList() : ['detallar_pedido'],
        'contentCustomPrompt': _customPromptCtrl.text.trim(),
      });
      await widget.onRefresh();
      if (mounted) {
        setState(() => _msg = _topicMode == 'auto' && _dailyStoriesCount > 1
            ? 'Guardado: $_dailyStoriesCount productos diarios en Historias (Post y Reel = 1 producto).'
            : 'Configuración de temas y enfoque guardada.');
      }
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final prods = _orderedProducts;
    final cal = (b?['calendar'] as List<dynamic>?) ?? [];

    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 14, 18, 32),
      children: [
        const TrimixSectionHeader(
          kicker: 'Paso 3 de 5',
          title: 'Temas y calendario diario',
          subtitle: 'Elige rotación automática de tus productos/PDFs o define tú exactamente de qué hablar.',
        ),

        CupertinoSlidingSegmentedControl<String>(
          groupValue: _topicMode,
          children: const {
            'auto': Padding(
              padding: EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: Text('Productos diarios', style: TextStyle(fontWeight: FontWeight.w500, fontSize: 13)),
            ),
            'custom': Padding(
              padding: EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: Text('Mismo tema', style: TextStyle(fontWeight: FontWeight.w500, fontSize: 13)),
            ),
          },
          onValueChanged: (v) {
            if (v != null) setState(() => _topicMode = v);
          },
        ),

        const SizedBox(height: 16),

        if (_topicMode == 'auto') ...[
          Container(
            padding: const EdgeInsets.all(12),
            margin: const EdgeInsets.only(bottom: 14),
            decoration: BoxDecoration(
              color: TrimixColors.tint,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: TrimixColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                DropdownButtonFormField<int>(
                  initialValue: const [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].contains(_dailyStoriesCount)
                      ? _dailyStoriesCount
                      : 1,
                  decoration: const InputDecoration(
                    labelText: 'Productos por día en Historias (1 a 20)',
                  ),
                  items: const [
                    DropdownMenuItem(value: 1, child: Text('1 producto al día (3 Historias)')),
                    DropdownMenuItem(value: 2, child: Text('2 productos distintos (2 Historias)')),
                    DropdownMenuItem(value: 3, child: Text('3 productos distintos (3 Historias)')),
                    DropdownMenuItem(value: 4, child: Text('4 productos distintos (4 Historias)')),
                    DropdownMenuItem(value: 5, child: Text('5 productos distintos (5 Historias)')),
                    DropdownMenuItem(value: 6, child: Text('6 productos distintos (6 Historias)')),
                    DropdownMenuItem(value: 8, child: Text('8 productos distintos (8 Historias)')),
                    DropdownMenuItem(value: 10, child: Text('10 productos distintos (10 Historias)')),
                    DropdownMenuItem(value: 12, child: Text('12 productos distintos (12 Historias)')),
                    DropdownMenuItem(value: 15, child: Text('15 productos distintos (15 Historias)')),
                    DropdownMenuItem(value: 20, child: Text('20 productos distintos (20 Historias)')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _dailyStoriesCount = v);
                      _saveStrategy();
                    }
                  },
                ),
                const SizedBox(height: 6),
                const Text(
                  'Solo aplica a las Historias. El Post Cuadrado y el Video Reel siempre destacan 1 producto principal al día.',
                  style: TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                ),
              ],
            ),
          ),
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Calendario temático (14 días)',
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                ),
              ),
              FilledButton.tonalIcon(
                onPressed: (_busy || prods.isEmpty) ? null : _autoOrganize,
                icon: const Icon(CupertinoIcons.calendar_badge_plus, size: 15),
                label: const Text('Organizar PDFs', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (cal.isEmpty || prods.isEmpty)
            const Text(
              'Sube un PDF o analiza tu página en el Paso 2 para generar el calendario automático.',
              style: TextStyle(fontSize: 13.5, color: TrimixColors.muted),
            )
          else
            SizedBox(
              height: 120,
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
                    width: 176,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: isToday ? TrimixColors.pink.withValues(alpha: 0.07) : TrimixColors.surface,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: isToday ? TrimixColors.pink : TrimixColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              isToday ? 'Hoy · ${day['dayLabel']}' : '${day['weekday']} · ${day['dayLabel']}',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: isToday ? FontWeight.w600 : FontWeight.w500,
                                color: isToday ? TrimixColors.pinkDeep : TrimixColors.muted,
                              ),
                            ),
                            const Spacer(),
                            Text(
                              (day['scheduledTime'] ?? '11:00').toString(),
                              style: const TextStyle(fontSize: 11, color: TrimixColors.muted),
                            ),
                          ],
                        ),
                        if (theme.isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            theme,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: TrimixColors.pinkDeep),
                          ),
                        ],
                        const SizedBox(height: 4),
                        Expanded(
                          child: Text(
                            formatProductWithPrice(prod),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                          ),
                        ),
                        if (angle.isNotEmpty)
                          Text(
                            angle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 11, color: TrimixColors.muted),
                          ),
                        if (prod != null)
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              InkWell(
                                onTap: () => _editProductDialog(prod),
                                child: const Padding(
                                  padding: EdgeInsets.all(4),
                                  child: Icon(Icons.edit_outlined, size: 16, color: TrimixColors.inkSoft),
                                ),
                              ),
                              InkWell(
                                onTap: () => _deleteProductById((prod['id'] ?? '').toString()),
                                child: const Padding(
                                  padding: EdgeInsets.all(4),
                                  child: Icon(CupertinoIcons.trash, size: 15, color: TrimixColors.danger),
                                ),
                              ),
                            ],
                          ),
                      ],
                    ),
                  );
                },
              ),
            ),

          if (prods.isNotEmpty) ...[
            const SizedBox(height: 20),
            Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Orden diario de productos',
                        style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Mantén presionado y arrastra cualquier producto para cambiar su día.',
                        style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
                      ),
                    ],
                  ),
                ),
                if (_savingOrder)
                  const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2, color: TrimixColors.pink),
                  )
                else
                  TrimixStatusChip(label: '${prods.length} productos', color: TrimixColors.muted),
              ],
            ),
            const SizedBox(height: 10),
            Container(
              decoration: BoxDecoration(
                color: TrimixColors.surface,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: TrimixColors.border),
              ),
              clipBehavior: Clip.antiAlias,
              child: ReorderableListView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                buildDefaultDragHandles: false,
                itemCount: prods.length,
                onReorder: _onReorderProducts,
                proxyDecorator: (child, index, animation) {
                  return Material(
                    elevation: 6,
                    color: TrimixColors.surface,
                    borderRadius: BorderRadius.circular(12),
                    shadowColor: Colors.black26,
                    child: child,
                  );
                },
                itemBuilder: (context, i) {
                  final p = prods[i];
                  final itemKey = ValueKey('prod_${p['id'] ?? i}_${p['name'] ?? ''}');
                  final meta = [
                    if ((p['price'] ?? '').toString().isNotEmpty) p['price'].toString(),
                    if ((p['category'] ?? '').toString().isNotEmpty) p['category'].toString(),
                  ].join(' · ');

                  return ReorderableDelayedDragStartListener(
                    key: itemKey,
                    index: i,
                    child: Container(
                      decoration: BoxDecoration(
                        color: i == 0 ? TrimixColors.pink.withValues(alpha: 0.04) : TrimixColors.surface,
                        border: i > 0
                            ? const Border(top: BorderSide(color: Color(0xFFE8EAED), width: 1))
                            : null,
                      ),
                      child: ListTile(
                        dense: true,
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 3),
                        leading: Container(
                          width: 28,
                          height: 28,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: i == 0 ? TrimixColors.pink : TrimixColors.tint,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            '${i + 1}',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: i == 0 ? Colors.white : TrimixColors.inkSoft,
                            ),
                          ),
                        ),
                        title: Row(
                          children: [
                            Expanded(
                              child: Text(
                                (p['name'] ?? '').toString(),
                                style: TextStyle(
                                  fontWeight: i == 0 ? FontWeight.w600 : FontWeight.w500,
                                  fontSize: 14,
                                  color: TrimixColors.ink,
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            if (i == 0) ...[
                              const SizedBox(width: 6),
                              const TrimixStatusChip(label: 'Hoy', color: TrimixColors.pinkDeep),
                            ],
                          ],
                        ),
                        subtitle: meta.isNotEmpty
                            ? Text(
                                meta,
                                style: const TextStyle(fontSize: 12.5, color: TrimixColors.muted),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              )
                            : Text(
                                'Día ${i + 1}',
                                style: const TextStyle(fontSize: 12, color: TrimixColors.muted),
                              ),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              tooltip: 'Editar',
                              constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                              padding: EdgeInsets.zero,
                              icon: const Icon(Icons.edit_outlined, size: 18, color: TrimixColors.inkSoft),
                              onPressed: () => _editProductDialog(p),
                            ),
                            IconButton(
                              tooltip: 'Eliminar',
                              constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                              padding: EdgeInsets.zero,
                              icon: const Icon(CupertinoIcons.trash, size: 17, color: TrimixColors.danger),
                              onPressed: () => _deleteProductById((p['id'] ?? '').toString(), fallbackIndex: i),
                            ),
                            ReorderableDragStartListener(
                              index: i,
                              child: const Padding(
                                padding: EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                                child: Icon(Icons.drag_handle_rounded, size: 20, color: TrimixColors.muted),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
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
              children: prods.take(8).map((p) {
                final label = formatProductWithPrice(p);
                return ActionChip(
                  label: Text(label, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w400)),
                  onPressed: () => setState(() => _customTopicCtrl.text = label),
                );
              }).toList(),
            ),
          ],
        ],

        const SizedBox(height: 20),
        const Divider(height: 1, color: TrimixColors.border),
        const SizedBox(height: 16),

        const Text(
          'Enfoque del contenido',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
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
              selectedColor: TrimixColors.pink.withValues(alpha: 0.12),
              checkmarkColor: TrimixColors.pinkDeep,
              label: Text(
                (ang['label'] ?? id).toString(),
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: sel ? FontWeight.w600 : FontWeight.w400,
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
          Text(_msg, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500, color: TrimixColors.pinkDeep)),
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
