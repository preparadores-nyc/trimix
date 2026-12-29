import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class StepTopicsView extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? activeBrand;
  final List<Map<String, dynamic>> contentAngles;
  final List<Map<String, dynamic>> templates;
  final Future<void> Function() onRefresh;
  final VoidCallback onBack;
  final VoidCallback onNext;

  const StepTopicsView({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.contentAngles,
    this.templates = const [],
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
  bool _dirty = false;
  bool _savingOrder = false;
  String _msg = '';
  String _loadedBrandId = '';
  String _productsSignature = '';

  @override
  void initState() {
    super.initState();
    _sync(widget.activeBrand);
    _customTopicCtrl.addListener(_markDirty);
    _customPromptCtrl.addListener(_markDirty);
  }

  void _markDirty() {
    if (!_dirty && mounted) setState(() => _dirty = true);
  }

  Future<void> _resetTab() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.resetBrandTab(b['id'].toString(), 'topics');
      await widget.onRefresh();
      if (mounted) {
        _sync(widget.activeBrand);
        setState(() {
          _dirty = false;
          _msg = 'Pestaña Temas reestablecida a valores de fábrica post-análisis.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _discardChanges() {
    _sync(widget.activeBrand);
    setState(() {
      _dirty = false;
      _msg = 'Cambios descartados.';
    });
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
    return list
        .map((e) => e is Map
            ? '${e['id'] ?? ''}:${e['name'] ?? ''}:${e['imageUrl'] ?? ''}:${e['preferredTemplateId'] ?? ''}'
            : e.toString())
        .join('|');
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
    _dirty = false;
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

  Future<void> _quickReplaceProductImage(Map<String, dynamic> prod) async {
    final b = widget.activeBrand;
    final pid = (prod['id'] ?? '').toString();
    if (b == null || pid.isEmpty) return;
    final picked = await FilePicker.platform.pickFiles(type: FileType.image, withData: true);
    if (picked == null || picked.files.isEmpty || picked.files.first.bytes == null) return;
    setState(() {
      _busy = true;
      _msg = 'Subiendo nueva imagen para "${prod['name'] ?? 'producto'}"...';
    });
    try {
      final f = picked.files.first;
      await widget.api.uploadProductImage(
        brandId: b['id'].toString(),
        productId: pid,
        bytes: f.bytes!,
        fileName: f.name,
      );
      await widget.onRefresh();
      if (mounted) {
        setState(() => _msg = 'Imagen actualizada y guardada en tu Biblioteca.');
      }
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _quickAssignFromLibrary(Map<String, dynamic> prod) async {
    final b = widget.activeBrand;
    final pid = (prod['id'] ?? '').toString();
    if (b == null || pid.isEmpty) return;
    final chosen = await showTrimixMediaLibrarySheet(
      context,
      api: widget.api,
      title: 'Elegir foto · ${(prod['name'] ?? '').toString()}',
      selectMode: true,
    );
    if (chosen == null || chosen.isEmpty) return;
    setState(() => _busy = true);
    try {
      await widget.api.assignLibraryImageToProduct(b['id'].toString(), pid, chosen);
      await widget.onRefresh();
      if (mounted) setState(() => _msg = 'Imagen asignada desde tu Biblioteca.');
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _quickDeleteProductImage(Map<String, dynamic> prod) async {
    final b = widget.activeBrand;
    final pid = (prod['id'] ?? '').toString();
    if (b == null || pid.isEmpty) return;
    setState(() => _busy = true);
    try {
      await widget.api.deleteProductImage(b['id'].toString(), pid);
      await widget.onRefresh();
      if (mounted) {
        setState(() => _msg = 'Imagen eliminada de "${prod['name'] ?? 'producto'}" (se conserva en tu Biblioteca).');
      }
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _previewProductImageFull(String rawUrl, String title) {
    final resolved = widget.api.resolveUrl(rawUrl);
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black,
        insetPadding: const EdgeInsets.all(16),
        child: Stack(
          children: [
            InteractiveViewer(
              minScale: 1.0,
              maxScale: 3.5,
              child: Center(
                child: Image.network(resolved, fit: BoxFit.contain),
              ),
            ),
            Positioned(
              top: 8,
              left: 12,
              right: 52,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: Colors.black54,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600),
                ),
              ),
            ),
            Positioned(
              top: 6,
              right: 6,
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

  Future<void> _openProductVisualSheet(Map<String, dynamic> prod) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final pid = (prod['id'] ?? '').toString();
    if (pid.isEmpty) return;

    final defaultImgCfg = (b['flyerStyleConfig']?['productImageConfig'] as Map<String, dynamic>?) ?? {};
    final curImgCfg = (prod['imageConfig'] as Map<String, dynamic>?) ?? {};
    String prefTpl = (prod['preferredTemplateId'] ?? '').toString();
    int sizePct = ((curImgCfg['sizePct'] ?? defaultImgCfg['sizePct'] ?? 36) is num)
        ? ((curImgCfg['sizePct'] ?? defaultImgCfg['sizePct'] ?? 36) as num).round().clamp(16, 72)
        : 36;
    String frameMode = const ['framed', 'feathered', 'none'].contains((curImgCfg['frameMode'] ?? defaultImgCfg['frameMode'] ?? '').toString())
        ? (curImgCfg['frameMode'] ?? defaultImgCfg['frameMode']).toString()
        : 'framed';
    int borderWidth = ((curImgCfg['borderWidth'] ?? defaultImgCfg['borderWidth'] ?? 6) is num)
        ? ((curImgCfg['borderWidth'] ?? defaultImgCfg['borderWidth'] ?? 6) as num).round().clamp(0, 24)
        : 6;
    String imgUrl = (prod['imageUrl'] ?? '').toString();
    bool sheetBusy = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: TrimixColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          final tplValid = prefTpl.isEmpty || widget.templates.any((t) => t['id'].toString() == prefTpl);
          final safeTpl = tplValid ? prefTpl : '';
          return Padding(
            padding: EdgeInsets.fromLTRB(20, 14, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 38,
                      height: 4,
                      decoration: BoxDecoration(color: TrimixColors.border, borderRadius: BorderRadius.circular(999)),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    'Foto y Flyer · ${(prod['name'] ?? 'Producto').toString()}',
                    style: const TextStyle(fontSize: 16.5, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: imgUrl.isNotEmpty
                            ? Image.network(
                                widget.api.resolveUrl(imgUrl),
                                width: 64,
                                height: 64,
                                fit: BoxFit.cover,
                                errorBuilder: (_, __, ___) => const SizedBox(width: 64, height: 64, child: Icon(CupertinoIcons.photo)),
                              )
                            : Container(
                                width: 64,
                                height: 64,
                                color: TrimixColors.tint,
                                alignment: Alignment.center,
                                child: const Icon(CupertinoIcons.photo, color: TrimixColors.muted),
                              ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            FilledButton.tonalIcon(
                              onPressed: sheetBusy
                                  ? null
                                  : () async {
                                      final picked = await FilePicker.platform.pickFiles(type: FileType.image, withData: true);
                                      if (picked == null || picked.files.isEmpty || picked.files.first.bytes == null) return;
                                      setSheetState(() => sheetBusy = true);
                                      try {
                                        final f = picked.files.first;
                                        final res = await widget.api.uploadProductImage(
                                          brandId: b['id'].toString(),
                                          productId: pid,
                                          bytes: f.bytes!,
                                          fileName: f.name,
                                        );
                                        await widget.onRefresh();
                                        setSheetState(() {
                                          imgUrl = (res['imageUrl'] ?? '').toString();
                                        });
                                      } finally {
                                        setSheetState(() => sheetBusy = false);
                                      }
                                    },
                              icon: const Icon(CupertinoIcons.cloud_upload, size: 16),
                              label: Text(imgUrl.isNotEmpty ? 'Cambiar foto' : 'Subir foto', style: const TextStyle(fontSize: 12.5)),
                            ),
                            OutlinedButton.icon(
                              onPressed: sheetBusy
                                  ? null
                                  : () async {
                                      final chosenUrl = await showTrimixMediaLibrarySheet(
                                        ctx,
                                        api: widget.api,
                                        title: 'Elegir foto de tu cuenta',
                                        selectMode: true,
                                      );
                                      if (chosenUrl == null || chosenUrl.isEmpty) return;
                                      setSheetState(() => sheetBusy = true);
                                      try {
                                        await widget.api.assignLibraryImageToProduct(b['id'].toString(), pid, chosenUrl);
                                        await widget.onRefresh();
                                        setSheetState(() => imgUrl = chosenUrl);
                                      } finally {
                                        setSheetState(() => sheetBusy = false);
                                      }
                                    },
                              icon: const Icon(CupertinoIcons.folder, size: 15),
                              label: const Text('Biblioteca', style: TextStyle(fontSize: 12.5)),
                            ),
                            if (imgUrl.isNotEmpty)
                              TextButton(
                                onPressed: sheetBusy
                                    ? null
                                    : () async {
                                        setSheetState(() => sheetBusy = true);
                                        try {
                                          await widget.api.deleteProductImage(b['id'].toString(), pid);
                                          await widget.onRefresh();
                                          setSheetState(() => imgUrl = '');
                                        } finally {
                                          setSheetState(() => sheetBusy = false);
                                        }
                                      },
                                child: const Text('Quitar foto', style: TextStyle(color: TrimixColors.danger, fontSize: 12.5)),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  DropdownButtonFormField<String>(
                    initialValue: safeTpl,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Plantilla de flyer para este producto'),
                    items: [
                      const DropdownMenuItem(value: '', child: Text('Usar plantilla general de la página')),
                      for (final t in widget.templates)
                        DropdownMenuItem(
                          value: t['id'].toString(),
                          child: Text((t['name'] ?? t['id']).toString(), overflow: TextOverflow.ellipsis),
                        ),
                    ],
                    onChanged: (v) => setSheetState(() => prefTpl = v ?? ''),
                  ),
                  const SizedBox(height: 12),
                  Text('Tamaño de la foto: $sizePct%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                  Slider(
                    value: sizePct.toDouble(),
                    min: 16,
                    max: 72,
                    divisions: 28,
                    activeColor: TrimixColors.pink,
                    onChanged: (v) => setSheetState(() => sizePct = v.round()),
                  ),
                  DropdownButtonFormField<String>(
                    initialValue: frameMode,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Marco de la imagen'),
                    items: const [
                      DropdownMenuItem(value: 'framed', child: Text('Con marco (grosor ajustable)')),
                      DropdownMenuItem(value: 'feathered', child: Text('Sin marco (borde difuminado)')),
                      DropdownMenuItem(value: 'none', child: Text('Sin marco (eliminación completa)')),
                    ],
                    onChanged: (v) {
                      if (v != null) setSheetState(() => frameMode = v);
                    },
                  ),
                  if (frameMode == 'framed') ...[
                    const SizedBox(height: 8),
                    Text('Grosor del borde del marco: ${borderWidth}px', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                    Slider(
                      value: borderWidth.toDouble(),
                      min: 0,
                      max: 24,
                      divisions: 24,
                      activeColor: TrimixColors.violet,
                      onChanged: (v) => setSheetState(() => borderWidth = v.round()),
                    ),
                  ],
                  const SizedBox(height: 6),
                  const Text(
                    'Puedes mover la foto arrastrándola manualmente en el Paso 4 (Diseño). Todo el contenido de la plantilla se adapta automáticamente.',
                    style: TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                  ),
                  const SizedBox(height: 14),
                  TrimixGradientButton(
                    label: 'Guardar ajustes del producto',
                    loading: sheetBusy,
                    onPressed: () async {
                      setSheetState(() => sheetBusy = true);
                      try {
                        await widget.api.updateProductSettings(
                          b['id'].toString(),
                          pid,
                          preferredTemplateId: prefTpl,
                          imageConfig: {
                            ...curImgCfg,
                            'sizePct': sizePct,
                            'frameMode': frameMode,
                            'borderWidth': borderWidth,
                          },
                        );
                        await widget.onRefresh();
                        if (ctx.mounted) Navigator.pop(ctx);
                      } finally {
                        if (ctx.mounted) setSheetState(() => sheetBusy = false);
                      }
                    },
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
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
        setState(() {
          _dirty = false;
          _msg = _topicMode == 'auto' && _dailyStoriesCount > 1
              ? '✓ Aplicado: $_dailyStoriesCount productos diarios en Historias (Post y Reel = 1 producto).'
              : '✓ Cambios aplicados en Temas y enfoque.';
        });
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
        TrimixSectionHeader(
          kicker: 'Paso 3 de 5',
          title: 'Temas y calendario diario',
          subtitle: 'Elige rotación automática de tus productos/PDFs o define tú exactamente de qué hablar.',
          trailing: TrimixResetTabButton(
            tabLabel: 'Temas',
            busy: _busy,
            onConfirmedReset: _resetTab,
          ),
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
            if (v != null) setState(() { _topicMode = v; _dirty = true; });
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
                      setState(() {
                        _dailyStoriesCount = v;
                        _dirty = true;
                      });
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
              const SizedBox(width: 6),
              IconButton.filledTonal(
                tooltip: 'Mi Biblioteca de Imágenes (carpetas)',
                onPressed: () => showTrimixMediaLibrarySheet(
                  context,
                  api: widget.api,
                  title: 'Mi Biblioteca de Imágenes',
                  selectMode: false,
                ),
                icon: const Icon(CupertinoIcons.folder_fill, size: 17),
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
              height: 140,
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
                  final dayImg = (prod?['imageUrl'] ?? '').toString();
                  return Container(
                    width: 196,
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
                        const SizedBox(height: 6),
                        Expanded(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (dayImg.isNotEmpty) ...[
                                GestureDetector(
                                  onTap: () => _previewProductImageFull(dayImg, (prod?['name'] ?? 'Producto').toString()),
                                  child: ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: Image.network(
                                      widget.api.resolveUrl(dayImg),
                                      width: 44,
                                      height: 44,
                                      fit: BoxFit.cover,
                                      errorBuilder: (_, __, ___) => const SizedBox(width: 44, height: 44, child: Icon(CupertinoIcons.photo, size: 18)),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                              ],
                              Expanded(
                                child: Text(
                                  formatProductWithPrice(prod),
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (angle.isNotEmpty)
                          Text(
                            angle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 10.5, color: TrimixColors.muted),
                          ),
                        if (prod != null)
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              InkWell(
                                onTap: _busy ? null : () => _quickReplaceProductImage(prod),
                                child: const Padding(
                                  padding: EdgeInsets.all(4),
                                  child: Icon(CupertinoIcons.photo_on_rectangle, size: 15, color: TrimixColors.pinkDeep),
                                ),
                              ),
                              if (dayImg.isNotEmpty)
                                InkWell(
                                  onTap: _busy ? null : () => _quickDeleteProductImage(prod),
                                  child: const Padding(
                                    padding: EdgeInsets.all(4),
                                    child: Icon(CupertinoIcons.xmark_circle, size: 15, color: TrimixColors.danger),
                                  ),
                                ),
                              InkWell(
                                onTap: () => _editProductDialog(prod),
                                child: const Padding(
                                  padding: EdgeInsets.all(4),
                                  child: Icon(Icons.edit_outlined, size: 15, color: TrimixColors.inkSoft),
                                ),
                              ),
                              InkWell(
                                onTap: () => _deleteProductById((prod['id'] ?? '').toString()),
                                child: const Padding(
                                  padding: EdgeInsets.all(4),
                                  child: Icon(CupertinoIcons.trash, size: 14, color: TrimixColors.danger),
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
                        'Orden diario y calendario automático',
                        style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Arrastra para cambiar el día. Ve, reemplaza o elimina la foto de cada producto aquí mismo.',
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
                  final imgUrl = (p['imageUrl'] ?? '').toString();

                  return ReorderableDelayedDragStartListener(
                    key: itemKey,
                    index: i,
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
                      decoration: BoxDecoration(
                        color: i == 0 ? TrimixColors.pink.withValues(alpha: 0.04) : TrimixColors.surface,
                        border: i > 0
                            ? const Border(top: BorderSide(color: Color(0xFFE8EAED), width: 1))
                            : null,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Container(
                                width: 26,
                                height: 26,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: i == 0 ? TrimixColors.pink : TrimixColors.tint,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  '${i + 1}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: i == 0 ? Colors.white : TrimixColors.inkSoft,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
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
                                    Text(
                                      meta.isNotEmpty ? meta : 'Día ${i + 1}',
                                      style: const TextStyle(fontSize: 12, color: TrimixColors.muted),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ],
                                ),
                              ),
                              IconButton(
                                tooltip: 'Plantilla y opciones del producto',
                                constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                                padding: EdgeInsets.zero,
                                icon: Icon(
                                  CupertinoIcons.slider_horizontal_3,
                                  size: 17,
                                  color: (p['preferredTemplateId'] ?? '').toString().isNotEmpty
                                      ? TrimixColors.pinkDeep
                                      : TrimixColors.inkSoft,
                                ),
                                onPressed: () => _openProductVisualSheet(p),
                              ),
                              IconButton(
                                tooltip: 'Editar texto del producto',
                                constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                                padding: EdgeInsets.zero,
                                icon: const Icon(Icons.edit_outlined, size: 17, color: TrimixColors.inkSoft),
                                onPressed: () => _editProductDialog(p),
                              ),
                              IconButton(
                                tooltip: 'Eliminar producto',
                                constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                                padding: EdgeInsets.zero,
                                icon: const Icon(CupertinoIcons.trash, size: 16, color: TrimixColors.danger),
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
                          const SizedBox(height: 8),
                          // Vista previa directa de la imagen del producto + Reemplazar / Biblioteca / Eliminar
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: imgUrl.isNotEmpty ? TrimixColors.bg : TrimixColors.tint.withValues(alpha: 0.55),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: imgUrl.isNotEmpty
                                    ? TrimixColors.pink.withValues(alpha: 0.25)
                                    : TrimixColors.border,
                              ),
                            ),
                            child: Row(
                              children: [
                                if (imgUrl.isNotEmpty) ...[
                                  GestureDetector(
                                    onTap: () => _previewProductImageFull(imgUrl, (p['name'] ?? 'Producto').toString()),
                                    child: ClipRRect(
                                      borderRadius: BorderRadius.circular(9),
                                      child: Image.network(
                                        widget.api.resolveUrl(imgUrl),
                                        width: 58,
                                        height: 58,
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, __, ___) => Container(
                                          width: 58,
                                          height: 58,
                                          color: TrimixColors.tint,
                                          alignment: Alignment.center,
                                          child: const Icon(CupertinoIcons.photo, size: 22, color: TrimixColors.muted),
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                ] else ...[
                                  Container(
                                    width: 44,
                                    height: 44,
                                    decoration: BoxDecoration(
                                      color: TrimixColors.surface,
                                      borderRadius: BorderRadius.circular(9),
                                      border: Border.all(color: TrimixColors.border),
                                    ),
                                    alignment: Alignment.center,
                                    child: const Icon(CupertinoIcons.photo, size: 20, color: TrimixColors.muted),
                                  ),
                                  const SizedBox(width: 10),
                                ],
                                Expanded(
                                  child: Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      FilledButton.tonalIcon(
                                        style: FilledButton.styleFrom(
                                          visualDensity: VisualDensity.compact,
                                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                          minimumSize: const Size(0, 32),
                                        ),
                                        onPressed: _busy ? null : () => _quickReplaceProductImage(p),
                                        icon: Icon(
                                          imgUrl.isNotEmpty ? CupertinoIcons.arrow_2_circlepath : CupertinoIcons.cloud_upload,
                                          size: 14,
                                        ),
                                        label: Text(
                                          imgUrl.isNotEmpty ? 'Reemplazar foto' : '+ Subir foto',
                                          style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600),
                                        ),
                                      ),
                                      OutlinedButton.icon(
                                        style: OutlinedButton.styleFrom(
                                          visualDensity: VisualDensity.compact,
                                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
                                          minimumSize: const Size(0, 32),
                                        ),
                                        onPressed: _busy ? null : () => _quickAssignFromLibrary(p),
                                        icon: const Icon(CupertinoIcons.folder, size: 13),
                                        label: const Text('Biblioteca', style: TextStyle(fontSize: 11.5)),
                                      ),
                                      if (imgUrl.isNotEmpty)
                                        TextButton.icon(
                                          style: TextButton.styleFrom(
                                            visualDensity: VisualDensity.compact,
                                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                                            minimumSize: const Size(0, 32),
                                            foregroundColor: TrimixColors.danger,
                                          ),
                                          onPressed: _busy ? null : () => _quickDeleteProductImage(p),
                                          icon: const Icon(CupertinoIcons.trash, size: 13),
                                          label: const Text('Eliminar foto', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                                        ),
                                    ],
                                  ),
                                ),
                              ],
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
                  _dirty = true;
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

        const SizedBox(height: 14),
        TrimixPresetTemplateCard(
          api: widget.api,
          activeBrand: widget.activeBrand,
          section: 'topics',
          title: 'Plantillas guardadas de Temas y Enfoque',
          subtitle: 'Guarda estos ajustes para usarlos en cualquier página de tu cuenta.',
          onBeforeSave: _saveStrategy,
          onApplied: widget.onRefresh,
        ),

        TrimixTabChangesBar(
          visible: _dirty,
          busy: _busy,
          label: 'Cambios sin aplicar en Temas',
          onDiscard: _discardChanges,
          onApply: _saveStrategy,
        ),

        TrimixStepNavBar(
          onBack: widget.onBack,
          nextLabel: 'Siguiente: Diseño',
          onNext: widget.onNext,
        ),
      ],
    );
  }
}
