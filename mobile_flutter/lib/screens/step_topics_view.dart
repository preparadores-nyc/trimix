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
  final Map<String, dynamic>? workingCalendarDay;
  final ValueChanged<Map<String, dynamic>>? onEnterWorkingDay;
  final VoidCallback? onExitWorkingDay;
  final Future<void> Function() onRefresh;
  final VoidCallback onBack;
  final VoidCallback onNext;

  const StepTopicsView({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.contentAngles,
    this.templates = const [],
    this.workingCalendarDay,
    this.onEnterWorkingDay,
    this.onExitWorkingDay,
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
  final _postDescCtrl = TextEditingController();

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

  // Vista de calendario (Semana 7d / 2 semanas 14d / Mes 30d) + expansión multimedia por día
  String _calendarViewMode = 'two_weeks';
  int? _expandedDayOffset;
  bool _loadingDayPreview = false;
  Map<String, dynamic>? _expandedDayData;
  String _expandedDayTab = 'stories';
  final Set<String> _expandedPhotoProdIds = {};

  // Descripción del producto para Post cuadrado y Reel (colapsada inicialmente)
  String _postDescTone = 'moderno';
  bool _postDescBusy = false;
  String _postDescMsg = '';

  static const List<Map<String, String>> _toneOptions = [
    {'id': 'moderno', 'label': 'Moderno y Fresco'},
    {'id': 'atrevido', 'label': 'Atrevido y Disruptivo'},
    {'id': 'corporativo', 'label': 'Corporativo'},
    {'id': 'clasico', 'label': 'Clásico y Confiable'},
    {'id': 'cercano', 'label': 'Cercano y Humano'},
    {'id': 'urgente', 'label': 'Oferta Urgente'},
    {'id': 'elegante', 'label': 'Elegante / Premium'},
  ];

  @override
  void initState() {
    super.initState();
    _sync(widget.activeBrand);
    _customTopicCtrl.addListener(_markDirty);
    _customPromptCtrl.addListener(_markDirty);
    _postDescCtrl.addListener(_markDirty);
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
    _postDescCtrl.text = (b['productPostDescription'] ?? '').toString();
    final vm = (b['calendarConfig']?['viewMode'] ?? 'two_weeks').toString();
    _calendarViewMode = const ['week', 'two_weeks', 'month'].contains(vm) ? vm : 'two_weeks';
    _expandedDayOffset = null;
    _expandedDayData = null;
    final ang = (b['contentAngles'] as List<dynamic>?)?.map((e) => e.toString()).toSet() ?? {};
    if (ang.isNotEmpty) _selectedAngles = ang;
    _dirty = false;
    _syncProducts(b);
  }

  @override
  void dispose() {
    _customTopicCtrl.dispose();
    _customPromptCtrl.dispose();
    _postDescCtrl.dispose();
    super.dispose();
  }

  int get _calendarDaysCount => _calendarViewMode == 'week'
      ? 7
      : (_calendarViewMode == 'month' ? 30 : 14);

  Future<void> _setCalendarViewMode(String mode) async {
    setState(() {
      _calendarViewMode = mode;
      _expandedDayOffset = null;
      _expandedDayData = null;
    });
    final b = widget.activeBrand;
    if (b == null) return;
    try {
      final calCfg = Map<String, dynamic>.from((b['calendarConfig'] as Map<String, dynamic>?) ?? {});
      calCfg['viewMode'] = mode;
      await widget.api.saveProductOrder(b['id'].toString(), products: _orderedProducts, calendarConfig: calCfg);
    } catch (_) {}
  }

  Future<void> _toggleExpandCalendarDay(int dayOffset) async {
    final b = widget.activeBrand;
    if (b == null) return;
    if (_expandedDayOffset == dayOffset && _expandedDayData != null) {
      setState(() {
        _expandedDayOffset = null;
        _expandedDayData = null;
      });
      return;
    }
    setState(() {
      _expandedDayOffset = dayOffset;
      _expandedDayTab = 'stories';
      _loadingDayPreview = true;
      _expandedDayData = null;
    });
    try {
      final res = await widget.api.getCalendarDayPreview(b['id'].toString(), dayOffset);
      if (mounted && _expandedDayOffset == dayOffset) {
        setState(() {
          _expandedDayData = res;
          _loadingDayPreview = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _loadingDayPreview = false;
          _msg = e.toString();
        });
      }
    }
  }

  Future<void> _loadSuggestedPostDesc() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _postDescBusy = true;
      _postDescMsg = 'Cargando descripción sugerida del día...';
    });
    try {
      final res = await widget.api.previewBatchCopy(brandId: b['id'].toString());
      final cap = (res['draft']?['caption'] ?? '').toString();
      if (mounted) {
        setState(() {
          _postDescCtrl.text = cap;
          _dirty = true;
          _postDescMsg = 'Descripción cargada. Edítala y toca "Aplicar".';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _postDescMsg = e.toString());
    } finally {
      if (mounted) setState(() => _postDescBusy = false);
    }
  }

  Future<void> _suggestPostDescByTone() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _postDescBusy = true;
      _postDescMsg = 'Generando descripción en tono "$_postDescTone"...';
    });
    try {
      final res = await widget.api.suggestBatchCopy(brandId: b['id'].toString(), tone: _postDescTone);
      final cap = (res['draft']?['caption'] ?? '').toString();
      if (mounted) {
        setState(() {
          _postDescCtrl.text = cap;
          _dirty = true;
          _postDescMsg = 'Descripción generada en tono "$_postDescTone". Toca "Aplicar" para guardar.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _postDescMsg = e.toString());
    } finally {
      if (mounted) setState(() => _postDescBusy = false);
    }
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
        'productPostDescription': _postDescCtrl.text.trim(),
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
          title: 'Tema y calendario',
          subtitle: 'Elige vista semanal, quincenal o mensual, toca cualquier día para ver su contenido completo y edita la descripción del Post y Reel.',
          trailing: TrimixResetTabButton(
            tabLabel: 'Tema',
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
              Expanded(
                child: Text(
                  _calendarViewMode == 'week'
                      ? 'Calendario (Semana · 7 días)'
                      : _calendarViewMode == 'month'
                          ? 'Calendario (Mes completo · 30 días)'
                          : 'Calendario (2 semanas · 14 días)',
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                ),
              ),
              FilledButton.tonalIcon(
                onPressed: (_busy || prods.isEmpty) ? null : _autoOrganize,
                icon: const Icon(CupertinoIcons.calendar_badge_plus, size: 15),
                label: const Text('Organizar', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
              ),
              const SizedBox(width: 4),
              IconButton.filledTonal(
                tooltip: 'Mi Biblioteca de Imágenes (carpetas)',
                onPressed: () => showTrimixMediaLibrarySheet(
                  context,
                  api: widget.api,
                  title: 'Mi Biblioteca de Imágenes',
                  selectMode: false,
                ),
                icon: const Icon(CupertinoIcons.folder_fill, size: 16),
              ),
            ],
          ),
          const SizedBox(height: 8),
          CupertinoSlidingSegmentedControl<String>(
            groupValue: _calendarViewMode,
            children: const {
              'week': Padding(
                padding: EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                child: Text('Semana (7d)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
              ),
              'two_weeks': Padding(
                padding: EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                child: Text('2 sem. (14d)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
              ),
              'month': Padding(
                padding: EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                child: Text('Mes (30d)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
              ),
            },
            onValueChanged: (v) {
              if (v != null) _setCalendarViewMode(v);
            },
          ),
          const SizedBox(height: 10),
          if (cal.isEmpty || prods.isEmpty)
            const Text(
              'Sube un PDF o analiza tu página en el Paso 2 para generar el calendario automático.',
              style: TextStyle(fontSize: 13.5, color: TrimixColors.muted),
            )
          else ...[
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: _calendarViewMode == 'month' ? 3 : 2,
                mainAxisSpacing: 8,
                crossAxisSpacing: 8,
                childAspectRatio: _calendarViewMode == 'month' ? 0.92 : 1.18,
              ),
              itemCount: cal.length > _calendarDaysCount ? _calendarDaysCount : cal.length,
              itemBuilder: (_, i) {
                final day = cal[i] as Map<String, dynamic>;
                final isToday = day['isToday'] == true;
                final isExp = _expandedDayOffset == i;
                final prod = day['product'] as Map<String, dynamic>?;
                final dayImg = (prod?['imageUrl'] ?? '').toString();
                return GestureDetector(
                  onTap: () => _toggleExpandCalendarDay(i),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 160),
                    padding: const EdgeInsets.all(9),
                    decoration: BoxDecoration(
                      color: isExp
                          ? TrimixColors.pink.withValues(alpha: 0.11)
                          : isToday
                              ? TrimixColors.pink.withValues(alpha: 0.05)
                              : TrimixColors.surface,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: (isExp || isToday) ? TrimixColors.pink : TrimixColors.border,
                        width: isExp ? 1.8 : 1,
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                isToday ? 'Hoy · ${day['dayLabel']}' : '${day['weekday']} ${day['dayLabel']}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: _calendarViewMode == 'month' ? 10 : 11,
                                  fontWeight: (isToday || isExp) ? FontWeight.w700 : FontWeight.w600,
                                  color: (isToday || isExp) ? TrimixColors.pinkDeep : TrimixColors.muted,
                                ),
                              ),
                            ),
                            Icon(
                              isExp ? Icons.keyboard_arrow_up_rounded : Icons.keyboard_arrow_down_rounded,
                              size: 16,
                              color: isExp ? TrimixColors.pinkDeep : TrimixColors.muted,
                            ),
                          ],
                        ),
                        const SizedBox(height: 5),
                        Expanded(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (dayImg.isNotEmpty) ...[
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(6),
                                  child: Image.network(
                                    widget.api.resolveUrl(dayImg),
                                    width: _calendarViewMode == 'month' ? 28 : 38,
                                    height: _calendarViewMode == 'month' ? 28 : 38,
                                    fit: BoxFit.cover,
                                    errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                                  ),
                                ),
                                const SizedBox(width: 6),
                              ],
                              Expanded(
                                child: Text(
                                  formatProductWithPrice(prod),
                                  maxLines: _calendarViewMode == 'month' ? 3 : 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: _calendarViewMode == 'month' ? 11 : 12.5,
                                    fontWeight: FontWeight.w600,
                                    color: TrimixColors.ink,
                                    height: 1.25,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        Text(
                          isExp ? 'Viendo contenido ▲' : 'Ver contenido ▾',
                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
            if (_expandedDayOffset != null) _buildExpandedCalendarDayCard(),
          ],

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
                          // Optimización de espacio: si el producto NO tiene imagen, mostrar compacto y colapsado para expandir
                          if (imgUrl.isNotEmpty || _expandedPhotoProdIds.contains((p['id'] ?? '$i').toString())) ...[
                            const SizedBox(height: 8),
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
                                          width: 52,
                                          height: 52,
                                          fit: BoxFit.cover,
                                          errorBuilder: (_, __, ___) => const SizedBox(width: 52, height: 52, child: Icon(CupertinoIcons.photo, size: 20)),
                                        ),
                                      ),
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
                                            minimumSize: const Size(0, 30),
                                          ),
                                          onPressed: _busy ? null : () => _quickReplaceProductImage(p),
                                          icon: Icon(
                                            imgUrl.isNotEmpty ? CupertinoIcons.arrow_2_circlepath : CupertinoIcons.cloud_upload,
                                            size: 13.5,
                                          ),
                                          label: Text(
                                            imgUrl.isNotEmpty ? 'Cambiar foto' : '+ Subir foto',
                                            style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600),
                                          ),
                                        ),
                                        OutlinedButton.icon(
                                          style: OutlinedButton.styleFrom(
                                            visualDensity: VisualDensity.compact,
                                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
                                            minimumSize: const Size(0, 30),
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
                                              minimumSize: const Size(0, 30),
                                              foregroundColor: TrimixColors.danger,
                                            ),
                                            onPressed: _busy ? null : () => _quickDeleteProductImage(p),
                                            icon: const Icon(CupertinoIcons.trash, size: 13),
                                            label: const Text('Quitar', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                                          )
                                        else
                                          TextButton(
                                            style: TextButton.styleFrom(
                                              visualDensity: VisualDensity.compact,
                                              minimumSize: const Size(0, 30),
                                            ),
                                            onPressed: () => setState(() => _expandedPhotoProdIds.remove((p['id'] ?? '$i').toString())),
                                            child: const Text('Ocultar', style: TextStyle(fontSize: 11)),
                                          ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ] else
                            Padding(
                              padding: const EdgeInsets.only(top: 4, left: 36),
                              child: InkWell(
                                borderRadius: BorderRadius.circular(8),
                                onTap: () => setState(() => _expandedPhotoProdIds.add((p['id'] ?? '$i').toString())),
                                child: const Padding(
                                  padding: EdgeInsets.symmetric(vertical: 2, horizontal: 4),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(CupertinoIcons.photo, size: 12.5, color: TrimixColors.muted),
                                      SizedBox(width: 4),
                                      Text(
                                        '+ Agregar foto opcional ▾',
                                        style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w500, color: TrimixColors.muted),
                                      ),
                                    ],
                                  ),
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

        const SizedBox(height: 18),

        // DESCRIPCIÓN DEL PRODUCTO (POST CUADRADO Y REEL) · COLAPSADA PRIMERAMENTE
        TrimixCollapsibleCard(
          title: 'Descripción del producto (Post cuadrado y Reel)',
          badge: _postDescCtrl.text.trim().isNotEmpty ? 'Personalizada' : 'Ver y modificar · Colapsado',
          badgeColor: _postDescCtrl.text.trim().isNotEmpty ? TrimixColors.ok : TrimixColors.muted,
          icon: CupertinoIcons.doc_text,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 8),
              const Text(
                'Texto descriptivo que acompañará al Post Cuadrado (1:1) y al Video Reel. Déjalo vacío para redacción automática diaria.',
                style: TextStyle(fontSize: 12, color: TrimixColors.muted, height: 1.4),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _postDescTone,
                      isExpanded: true,
                      decoration: const InputDecoration(isDense: true, labelText: 'Tono'),
                      items: _toneOptions
                          .map((t) => DropdownMenuItem(value: t['id']!, child: Text(t['label']!, style: const TextStyle(fontSize: 12.5))))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setState(() => _postDescTone = v);
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: TrimixColors.pink),
                    onPressed: _postDescBusy ? null : _suggestPostDescByTone,
                    child: const Text('Generar', style: TextStyle(fontSize: 12)),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  FilledButton.tonal(
                    onPressed: _postDescBusy ? null : _loadSuggestedPostDesc,
                    child: const Text('Cargar sugerida del día', style: TextStyle(fontSize: 12)),
                  ),
                  if (_postDescCtrl.text.trim().isNotEmpty)
                    TextButton(
                      onPressed: () {
                        setState(() {
                          _postDescCtrl.clear();
                          _dirty = true;
                          _postDescMsg = 'Se usará descripción automática por producto.';
                        });
                      },
                      child: const Text('Usar automática', style: TextStyle(fontSize: 12)),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _postDescCtrl,
                maxLines: 5,
                style: const TextStyle(fontSize: 13, height: 1.4),
                decoration: const InputDecoration(
                  labelText: 'Descripción de Post cuadrado y Reel',
                  hintText: 'Toca "Cargar sugerida del día" para revisar y editar...',
                ),
              ),
              if (_postDescMsg.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(_postDescMsg, style: const TextStyle(fontSize: 11.5, color: TrimixColors.pinkDeep)),
              ],
            ],
          ),
        ),

        // ENFOQUE DEL CONTENIDO · COLAPSADO POR DEFECTO PARA OPTIMIZAR ESPACIO
        TrimixCollapsibleCard(
          title: 'Enfoque del contenido',
          badge: '${_selectedAngles.length} activo${_selectedAngles.length == 1 ? '' : 's'} · Expandir',
          badgeColor: TrimixColors.pinkDeep,
          icon: CupertinoIcons.slider_horizontal_3,
          child: Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Wrap(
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
                      fontSize: 12.5,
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
          ),
        ),

        // INDICACIONES ADICIONALES · COLAPSADA SI NO SE HA OCUPADO
        TrimixCollapsibleCard(
          title: 'Indicaciones adicionales',
          badge: _customPromptCtrl.text.trim().isNotEmpty ? 'Configuradas' : 'Opcional · Colapsado',
          icon: CupertinoIcons.text_quote,
          initiallyExpanded: _customPromptCtrl.text.trim().isNotEmpty,
          child: Padding(
            padding: const EdgeInsets.only(top: 10),
            child: TextField(
              controller: _customPromptCtrl,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Indicaciones adicionales (opcional)',
                hintText: 'Ej: Sin dinero por adelantado y entrega en menos de 2 minutos...',
              ),
            ),
          ),
        ),

        const SizedBox(height: 8),
        TrimixGradientButton(
          label: 'Guardar tema y calendario',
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
          title: 'Plantillas guardadas de Tema y calendario',
          subtitle: 'Guarda estos ajustes para usarlos en cualquier página de tu cuenta.',
          onBeforeSave: _saveStrategy,
          onApplied: widget.onRefresh,
        ),

        TrimixTabChangesBar(
          visible: _dirty,
          busy: _busy,
          label: 'Cambios sin aplicar en Tema',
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

  Widget _buildExpandedCalendarDayCard() {
    if (_loadingDayPreview) {
      return Container(
        margin: const EdgeInsets.only(top: 10),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: TrimixColors.surface,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: TrimixColors.pink.withValues(alpha: 0.35)),
        ),
        child: const Row(
          children: [
            SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: TrimixColors.pink)),
            SizedBox(width: 10),
            Expanded(
              child: Text('Cargando contenido multimedia completo de este día...', style: TextStyle(fontSize: 12.5, color: TrimixColors.muted)),
            ),
          ],
        ),
      );
    }
    final data = _expandedDayData;
    if (data == null) return const SizedBox.shrink();
    final day = (data['day'] as Map<String, dynamic>?) ?? {};
    final draft = (data['draft'] as Map<String, dynamic>?) ?? {};
    final tpl = (data['template'] as Map<String, dynamic>?) ?? {};
    final reelMeta = (data['reel'] as Map<String, dynamic>?) ?? {};
    final stories = (draft['stories'] as List<dynamic>?) ?? [];
    final feed = (draft['feed'] as Map<String, dynamic>?) ?? {};
    final reel = (draft['reel'] as Map<String, dynamic>?) ?? {};
    final scenes = (reel['scenes'] as List<dynamic>?) ?? [];
    final caption = (draft['caption'] ?? '').toString();
    final prodName = formatProductWithPrice(day['product'] as Map<String, dynamic>?);

    Widget buildBody() {
      if (_expandedDayTab == 'stories') {
        return Column(
          children: [
            for (var i = 0; i < stories.length; i++)
              if (stories[i] is Map)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: TrimixColors.bg,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: TrimixColors.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'HISTORIA ${i + 1}/${stories.length}${(stories[i]['tag'] ?? '').toString().isNotEmpty ? ' · ${stories[i]['tag']}' : ''}',
                        style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: TrimixColors.pinkDeep),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        '${stories[i]['headline'] ?? ''}${(stories[i]['accent'] ?? '').toString().isNotEmpty ? ' — ${stories[i]['accent']}' : ''}',
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                      ),
                      if ((stories[i]['detailDescription'] ?? '').toString().isNotEmpty) ...[
                        const SizedBox(height: 3),
                        Text((stories[i]['detailDescription'] ?? '').toString(), style: const TextStyle(fontSize: 12, color: TrimixColors.inkSoft)),
                      ],
                      if (stories[i]['cards'] is List)
                        for (final c in (stories[i]['cards'] as List))
                          if (c is Map)
                            Padding(
                              padding: const EdgeInsets.only(top: 3),
                              child: Text('• ${c['title'] ?? ''}: ${c['desc'] ?? ''}', style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted)),
                            ),
                    ],
                  ),
                ),
          ],
        );
      }
      if (_expandedDayTab == 'feed') {
        final cards = (feed['cards'] as List<dynamic>?) ?? [];
        return Container(
          width: double.infinity,
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: TrimixColors.bg,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: TrimixColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('POST CUADRADO 1:1 · ${tpl['feedName'] ?? 'Plantilla'}', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: TrimixColors.pinkDeep)),
              const SizedBox(height: 4),
              Text('${feed['headline'] ?? ''}${(feed['accent'] ?? '').toString().isNotEmpty ? ' — ${feed['accent']}' : ''}',
                  style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: TrimixColors.ink)),
              if ((feed['detailDescription'] ?? '').toString().isNotEmpty) ...[
                const SizedBox(height: 4),
                Text((feed['detailDescription'] ?? '').toString(), style: const TextStyle(fontSize: 12, color: TrimixColors.inkSoft)),
              ],
              for (final c in cards)
                if (c is Map)
                  Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: Text('• ${c['title'] ?? ''}: ${c['desc'] ?? ''}', style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted)),
                  ),
            ],
          ),
        );
      }
      if (_expandedDayTab == 'reel') {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Estilo: ${reelMeta['styleName'] ?? 'Sincronizado'} · ${reelMeta['durationSec'] ?? 12}s',
              style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: TrimixColors.violet),
            ),
            const SizedBox(height: 6),
            for (var i = 0; i < scenes.length; i++)
              if (scenes[i] is Map)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 6),
                  padding: const EdgeInsets.all(9),
                  decoration: BoxDecoration(
                    color: TrimixColors.bg,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: TrimixColors.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('ESCENA ${i + 1} · ${scenes[i]['kicker'] ?? ''}', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: TrimixColors.violet)),
                      Text((scenes[i]['headline'] ?? '').toString(), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                      if ((scenes[i]['body'] ?? '').toString().isNotEmpty)
                        Text((scenes[i]['body'] ?? '').toString(), style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted)),
                    ],
                  ),
                ),
          ],
        );
      }
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: TrimixColors.bg,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: TrimixColors.border),
        ),
        child: Text(caption.isNotEmpty ? caption : 'Sin descripción generada.', style: const TextStyle(fontSize: 12.5, height: 1.42, color: TrimixColors.inkSoft)),
      );
    }

    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: TrimixColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: TrimixColors.pink.withValues(alpha: 0.4), width: 1.4),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${day['isToday'] == true ? 'HOY' : (day['weekday'] ?? 'Día')} · ${day['dayLabel'] ?? ''}',
                      style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: TrimixColors.pinkDeep),
                    ),
                    Text(prodName, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: TrimixColors.ink)),
                  ],
                ),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                onPressed: () => setState(() {
                  _expandedDayOffset = null;
                  _expandedDayData = null;
                }),
                icon: const Icon(Icons.close_rounded, size: 18),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              TrimixStatusChip(label: 'Flyer: ${tpl['storyName'] ?? 'Plantilla'}', color: TrimixColors.pinkDeep),
              TrimixStatusChip(label: 'Reel: ${reelMeta['styleName'] ?? 'Sync'} (${reelMeta['durationSec'] ?? 12}s)', color: TrimixColors.violet),
            ],
          ),
          const SizedBox(height: 10),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final t in [
                  ('stories', 'Historias (${stories.length})'),
                  ('feed', 'Post 1:1'),
                  ('reel', 'Reel (${scenes.length})'),
                  ('caption', 'Descripción'),
                ]) ...[
                  ChoiceChip(
                    selected: _expandedDayTab == t.$1,
                    showCheckmark: false,
                    selectedColor: TrimixColors.pink,
                    label: Text(
                      t.$2,
                      style: TextStyle(fontSize: 11.5, color: _expandedDayTab == t.$1 ? Colors.white : TrimixColors.inkSoft),
                    ),
                    onSelected: (_) => setState(() => _expandedDayTab = t.$1),
                  ),
                  const SizedBox(width: 6),
                ],
              ],
            ),
          ),
          const SizedBox(height: 10),
          buildBody(),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: TrimixColors.pink),
                  onPressed: () => _openFullDayEditorSheet(_expandedDayData!),
                  icon: const Icon(CupertinoIcons.pencil_ellipsis_rectangle, size: 16),
                  label: const Text('Editar textos del día', style: TextStyle(fontSize: 12.2)),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: _busy ? null : () => _replicateDayPhilosophyToMonth(_expandedDayData!),
                icon: const Icon(CupertinoIcons.sparkles, size: 15),
                label: const Text('Replicar mes', style: TextStyle(fontSize: 12)),
              ),
            ],
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: TrimixColors.pinkDeep,
                side: BorderSide(color: TrimixColors.pink.withValues(alpha: 0.5)),
              ),
              onPressed: () {
                final dateKey = (_expandedDayData?['dateKey'] ?? day['date'] ?? '').toString();
                final label = '${day['isToday'] == true ? 'HOY' : (day['weekday'] ?? 'Día')} · ${day['dayLabel'] ?? dateKey}';
                widget.onEnterWorkingDay?.call({
                  'dayOffset': _expandedDayOffset ?? 0,
                  'dateKey': dateKey,
                  'label': label,
                  'productName': prodName,
                });
                widget.onNext();
              },
              icon: const Icon(CupertinoIcons.calendar_badge_plus, size: 16),
              label: const Text(
                'Trabajar este día en Tema → Diseño → Publicar',
                style: TextStyle(fontSize: 12.2, fontWeight: FontWeight.w600),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _replicateDayPhilosophyToMonth(Map<String, dynamic> d, {Map<String, dynamic>? overridePlan}) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final dateKey = (d['dateKey'] ?? d['day']?['date'] ?? '').toString();
    final dayOffset = _expandedDayOffset ?? 0;
    final dayPlan = overridePlan ?? Map<String, dynamic>.from((d['dayPlan'] as Map?) ?? {});
    setState(() {
      _busy = true;
      _msg = 'Analizando filosofía de escritura y replicando al resto del mes...';
    });
    try {
      final res = await widget.api.applyCalendarDayStyleToMonth(
        b['id'].toString(),
        dateKey: dateKey,
        dayOffset: dayOffset,
        dayPlan: dayPlan,
      );
      await widget.onRefresh();
      final refreshed = await widget.api.getCalendarDayPreview(b['id'].toString(), dayOffset);
      if (mounted) {
        setState(() {
          _expandedDayData = refreshed;
          _msg = '✓ Replicado a ${res['replicatedCount'] ?? 29} días del mes (${res['philosophy']?['label'] ?? 'Análisis gratuito'}).';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openFullDayEditorSheet(Map<String, dynamic> d) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final dateKey = (d['dateKey'] ?? d['day']?['date'] ?? '').toString();
    final dayOffset = _expandedDayOffset ?? 0;
    final draft = (d['draft'] is Map) ? Map<String, dynamic>.from(d['draft'] as Map) : <String, dynamic>{};
    final stories = (draft['stories'] as List<dynamic>?) ?? [];
    final feed = (draft['feed'] is Map) ? Map<String, dynamic>.from(draft['feed'] as Map) : <String, dynamic>{};
    final reel = (draft['reel'] is Map) ? Map<String, dynamic>.from(draft['reel'] as Map) : <String, dynamic>{};
    final scenes = (reel['scenes'] as List<dynamic>?) ?? [];
    final savedPlan = (d['dayPlan'] is Map) ? Map<String, dynamic>.from(d['dayPlan'] as Map) : <String, dynamic>{};
    final styleOv = (savedPlan['flyerStyleOverrides'] is Map)
        ? Map<String, dynamic>.from(savedPlan['flyerStyleOverrides'] as Map)
        : <String, dynamic>{};
    final products = ((b['products'] as List<dynamic>?) ?? [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();

    List<Map<String, dynamic>> copyTpls = [];
    try {
      final ct = await widget.api.listCopyTemplates();
      copyTpls = ((ct['templates'] as List<dynamic>?) ?? [])
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } catch (_) {}

    const allReelStyleItems = <Map<String, String>>[
      {'id': 'flyer_sync', 'label': 'Sincronizado con Flyers'},
      {'id': 'cinema_3d', 'label': 'Animación 3D Cinematográfica'},
      {'id': 'presenter_hd', 'label': 'Presentador explicando HD'},
      {'id': 'animation_2d', 'label': 'Animación 2D Explicativa'},
      {'id': 'energetic_sport', 'label': 'Energético / Alto impacto'},
      {'id': 'corporate_exec', 'label': 'Corporativo elegante'},
      {'id': 'luxury_editorial', 'label': 'Editorial de lujo'},
      {'id': 'gothic_dark', 'label': 'Gótico / Oscuro dramático'},
      {'id': 'neon_cyber', 'label': 'Neón / Cyberpunk'},
      {'id': 'minimal_saas', 'label': 'Minimal Tech / SaaS'},
      {'id': 'kinetic_promo', 'label': 'Tipografía Cinética Promo'},
      {'id': 'story_documentary', 'label': 'Storytelling Documental'},
      {'id': 'retro_y2k', 'label': 'Retro Y2K / Pop'},
    ];

    String selectedProdId = (savedPlan['productId'] ?? d['day']?['product']?['id'] ?? '').toString();
    String selectedStoryTpl = (savedPlan['storyTemplateId'] ?? d['template']?['storyId'] ?? '').toString();
    if (!widget.templates.any((t) => t['id'].toString() == selectedStoryTpl)) {
      selectedStoryTpl = '';
    }
    String selectedFeedTpl = selectedStoryTpl;
    String rawReelStyle = (savedPlan['reelStyle'] ?? d['reel']?['styleId'] ?? 'flyer_sync').toString();
    String selectedReelStyle = allReelStyleItems.any((r) => r['id'] == rawReelStyle) ? rawReelStyle : 'flyer_sync';
    String rawLogo = (styleOv['logoVariant'] ?? 'auto').toString();
    String logoVariant = const ['auto', 'light', 'dark', 'none'].contains(rawLogo) ? rawLogo : 'auto';
    String rawColor = (styleOv['colorMode'] ?? 'original').toString();
    String colorMode = const ['original', 'random'].contains(rawColor) ? rawColor : 'original';
    double logoScale = ((styleOv['logoScale'] as num?)?.toDouble() ?? 1.0).clamp(0.6, 1.6);
    double fontScale = ((styleOv['fontScale'] as num?)?.toDouble() ?? 1.0).clamp(0.7, 1.5);
    String selectedPresetId = (savedPlan['appliedTextPresetId'] ?? '').toString();
    if (!copyTpls.any((p) => p['id'].toString() == selectedPresetId)) {
      selectedPresetId = '';
    }
    Map<String, dynamic>? customReelVid = savedPlan['customReelVideo'] is Map
        ? Map<String, dynamic>.from(savedPlan['customReelVideo'] as Map)
        : null;

    final savedStories = (savedPlan['copyDraft'] is Map && savedPlan['copyDraft']['stories'] is List)
        ? (savedPlan['copyDraft']['stories'] as List<dynamic>)
        : const [];
    Map<String, dynamic> mergeStory(int idx) {
      final base = idx < stories.length && stories[idx] is Map ? Map<String, dynamic>.from(stories[idx] as Map) : <String, dynamic>{};
      final ov = idx < savedStories.length && savedStories[idx] is Map ? Map<String, dynamic>.from(savedStories[idx] as Map) : <String, dynamic>{};
      return {...base, ...ov};
    }

    final s0 = mergeStory(0);
    final s1 = mergeStory(1);
    final s2 = mergeStory(2);
    final savedFeed = (savedPlan['copyDraft'] is Map && savedPlan['copyDraft']['feed'] is Map)
        ? Map<String, dynamic>.from(savedPlan['copyDraft']['feed'] as Map)
        : <String, dynamic>{};
    final mergedFeed = {...feed, ...savedFeed};
    final r0 = scenes.isNotEmpty && scenes[0] is Map ? Map<String, dynamic>.from(scenes[0] as Map) : <String, dynamic>{};
    final savedReelCopy = (savedPlan['copyDraft'] is Map && savedPlan['copyDraft']['reel'] is Map)
        ? Map<String, dynamic>.from(savedPlan['copyDraft']['reel'] as Map)
        : <String, dynamic>{};

    final s0Tag = TextEditingController(text: (s0['tag'] ?? '').toString());
    final s0Head = TextEditingController(text: (s0['headline'] ?? '').toString());
    final s0Acc = TextEditingController(text: (s0['accent'] ?? '').toString());
    final s0Det = TextEditingController(text: (s0['detailDescription'] ?? '').toString());
    final s0Cta = TextEditingController(text: (s0['ctaLabel'] ?? '').toString());

    final s1Head = TextEditingController(text: (s1['headline'] ?? '').toString());
    final s1Det = TextEditingController(text: (s1['detailDescription'] ?? '').toString());
    final s2Head = TextEditingController(text: (s2['headline'] ?? '').toString());
    final s2Det = TextEditingController(text: (s2['detailDescription'] ?? '').toString());

    final feedHead = TextEditingController(text: (mergedFeed['headline'] ?? '').toString());
    final feedDet = TextEditingController(text: (mergedFeed['detailDescription'] ?? '').toString());
    final reelTitle = TextEditingController(text: (savedReelCopy['title'] ?? r0['headline'] ?? '').toString());
    final reelHook = TextEditingController(text: (savedReelCopy['hook'] ?? r0['body'] ?? '').toString());
    final captionCtrl = TextEditingController(
      text: ((savedPlan['postDescription'] ?? '').toString().isNotEmpty
              ? savedPlan['postDescription']
              : (draft['caption'] ?? ''))
          .toString(),
    );

    Map<String, dynamic> buildPlan() => {
          'productId': selectedProdId,
          'postDescription': captionCtrl.text.trim(),
          'storyTemplateId': selectedStoryTpl,
          'feedTemplateId': selectedFeedTpl,
          'reelStyle': selectedReelStyle,
          'appliedTextPresetId': selectedPresetId,
          if (customReelVid != null) 'customReelVideo': customReelVid,
          'flyerStyleOverrides': {
            'logoVariant': logoVariant,
            'colorMode': colorMode,
            'logoScale': logoScale,
            'fontScale': fontScale,
          },
          'copyDraft': {
            'stories': [
              {
                'tag': s0Tag.text.trim(),
                'headline': s0Head.text.trim(),
                'accent': s0Acc.text.trim(),
                'detailDescription': s0Det.text.trim(),
                'ctaLabel': s0Cta.text.trim(),
              },
              {
                'tag': (s1['tag'] ?? '').toString(),
                'headline': s1Head.text.trim(),
                'accent': (s1['accent'] ?? '').toString(),
                'detailDescription': s1Det.text.trim(),
                'ctaLabel': s0Cta.text.trim(),
              },
              {
                'tag': (s2['tag'] ?? '').toString(),
                'headline': s2Head.text.trim(),
                'accent': (s2['accent'] ?? '').toString(),
                'detailDescription': s2Det.text.trim(),
                'ctaLabel': s0Cta.text.trim(),
              },
            ],
            'feed': {
              'tag': s0Tag.text.trim(),
              'headline': feedHead.text.trim(),
              'accent': s0Acc.text.trim(),
              'detailDescription': feedDet.text.trim(),
              'ctaLabel': s0Cta.text.trim(),
            },
            'reel': {
              'title': reelTitle.text.trim(),
              'hook': reelHook.text.trim(),
              'ctaLabel': s0Cta.text.trim(),
            },
          },
        };

    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: TrimixColors.bg,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) {
        String modalVidMsg = '';
        bool uploadingVid = false;
        return StatefulBuilder(
          builder: (ctx2, setModal) {
            return DraggableScrollableSheet(
              initialChildSize: 0.9,
              minChildSize: 0.55,
              maxChildSize: 0.96,
              expand: false,
              builder: (_, sc) => ListView(
                controller: sc,
                padding: EdgeInsets.fromLTRB(18, 14, 18, 28 + MediaQuery.viewInsetsOf(ctx2).bottom),
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Editar textos y diseño · $dateKey',
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: TrimixColors.ink),
                        ),
                      ),
                      IconButton(onPressed: () => Navigator.pop(ctx2), icon: const Icon(Icons.close)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: products.any((p) => p['id'].toString() == selectedProdId) ? selectedProdId : '',
                    decoration: const InputDecoration(labelText: 'Producto del día'),
                    items: [
                      const DropdownMenuItem(value: '', child: Text('Automático según rotación')),
                      ...products.map((p) => DropdownMenuItem(
                            value: p['id'].toString(),
                            child: Text('${p['name']} ${(p['price'] ?? '').toString()}', overflow: TextOverflow.ellipsis),
                          )),
                    ],
                    onChanged: (v) => setModal(() => selectedProdId = v ?? ''),
                  ),
                  if (copyTpls.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String>(
                      initialValue: copyTpls.any((p) => p['id'].toString() == selectedPresetId) ? selectedPresetId : '',
                      decoration: const InputDecoration(labelText: 'Cargar plantilla guardada de textos'),
                      items: [
                        const DropdownMenuItem(value: '', child: Text('Sin plantilla guardada')),
                        ...copyTpls.map((p) => DropdownMenuItem(value: p['id'].toString(), child: Text((p['name'] ?? '').toString()))),
                      ],
                      onChanged: (v) {
                        setModal(() => selectedPresetId = v ?? '');
                        final found = copyTpls.where((p) => p['id'].toString() == selectedPresetId).toList();
                        if (found.isNotEmpty && found.first['copy'] is Map) {
                          final snap = Map<String, dynamic>.from(found.first['copy'] as Map);
                          if ((snap['caption'] ?? '').toString().isNotEmpty) captionCtrl.text = snap['caption'].toString();
                          final cs = (snap['stories'] as List<dynamic>?) ?? [];
                          if (cs.isNotEmpty && cs[0] is Map) {
                            s0Tag.text = (cs[0]['tag'] ?? s0Tag.text).toString();
                            s0Head.text = (cs[0]['headline'] ?? s0Head.text).toString();
                            s0Acc.text = (cs[0]['accent'] ?? s0Acc.text).toString();
                            s0Det.text = (cs[0]['detailDescription'] ?? s0Det.text).toString();
                            s0Cta.text = (cs[0]['ctaLabel'] ?? s0Cta.text).toString();
                          }
                          if (snap['feed'] is Map) {
                            feedHead.text = (snap['feed']['headline'] ?? feedHead.text).toString();
                            feedDet.text = (snap['feed']['detailDescription'] ?? feedDet.text).toString();
                          }
                        }
                      },
                    ),
                  ],
                  const SizedBox(height: 12),
                  const Text('Textos Historia 1, 2 y 3', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                  const SizedBox(height: 6),
                  TextField(controller: s0Tag, decoration: const InputDecoration(labelText: 'Historia 1 · Etiqueta')),
                  const SizedBox(height: 8),
                  TextField(controller: s0Head, decoration: const InputDecoration(labelText: 'Historia 1 · Titular')),
                  const SizedBox(height: 8),
                  TextField(controller: s0Acc, decoration: const InputDecoration(labelText: 'Historia 1 · Subtítulo / Acento')),
                  const SizedBox(height: 8),
                  TextField(controller: s0Det, maxLines: 2, decoration: const InputDecoration(labelText: 'Historia 1 · Descripción')),
                  const SizedBox(height: 8),
                  TextField(controller: s0Cta, decoration: const InputDecoration(labelText: 'CTA / Botón del día')),
                  const SizedBox(height: 8),
                  TextField(controller: s1Head, decoration: const InputDecoration(labelText: 'Historia 2 · Titular')),
                  const SizedBox(height: 8),
                  TextField(controller: s1Det, maxLines: 2, decoration: const InputDecoration(labelText: 'Historia 2 · Descripción')),
                  const SizedBox(height: 8),
                  TextField(controller: s2Head, decoration: const InputDecoration(labelText: 'Historia 3 · Titular')),
                  const SizedBox(height: 8),
                  TextField(controller: s2Det, maxLines: 2, decoration: const InputDecoration(labelText: 'Historia 3 · Descripción')),
                  const SizedBox(height: 14),
                  const Text('Post Cuadrado 1:1 y Reel', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                  const SizedBox(height: 6),
                  TextField(controller: feedHead, decoration: const InputDecoration(labelText: 'Post 1:1 · Titular')),
                  const SizedBox(height: 8),
                  TextField(controller: feedDet, maxLines: 2, decoration: const InputDecoration(labelText: 'Post 1:1 · Texto')),
                  const SizedBox(height: 8),
                  TextField(controller: reelTitle, decoration: const InputDecoration(labelText: 'Reel · Titular escena 1')),
                  const SizedBox(height: 8),
                  TextField(controller: reelHook, decoration: const InputDecoration(labelText: 'Reel · Mensaje / Hook')),
                  const SizedBox(height: 8),
                  TextField(controller: captionCtrl, maxLines: 4, decoration: const InputDecoration(labelText: 'Descripción para redes (Post y Reel)')),
                  const SizedBox(height: 14),
                  const Text('Plantilla, Reel y video propio (≤ 10s)', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                  const SizedBox(height: 6),
                  DropdownButtonFormField<String>(
                    initialValue: widget.templates.any((t) => t['id'].toString() == selectedStoryTpl) ? selectedStoryTpl : '',
                    decoration: const InputDecoration(labelText: 'Plantilla de Flyer del día'),
                    items: [
                      const DropdownMenuItem(value: '', child: Text('Por defecto de la página')),
                      ...widget.templates.map((t) => DropdownMenuItem(value: t['id'].toString(), child: Text((t['name'] ?? t['id']).toString()))),
                    ],
                    onChanged: (v) => setModal(() {
                      selectedStoryTpl = v ?? '';
                      selectedFeedTpl = v ?? '';
                    }),
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: selectedReelStyle,
                    decoration: const InputDecoration(labelText: 'Estilo de Reel'),
                    items: allReelStyleItems
                        .map((item) => DropdownMenuItem(value: item['id']!, child: Text(item['label']!)))
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setModal(() => selectedReelStyle = v);
                    },
                  ),
                  const SizedBox(height: 8),
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: TrimixColors.surface,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: TrimixColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          customReelVid != null
                              ? 'Video propio activo: ${customReelVid!['originalName'] ?? customReelVid!['fileName']} (${customReelVid!['durationSec'] ?? 10}s)'
                              : 'Reemplazar Reel de $dateKey con tu propio video (máx. 10s)',
                          style: const TextStyle(fontSize: 12.2, fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 4),
                        const Text(
                          'Se eliminará automáticamente de nuestros servidores al publicarse.',
                          style: TextStyle(fontSize: 11, color: TrimixColors.muted),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: uploadingVid
                                    ? null
                                    : () async {
                                        final picked = await FilePicker.platform.pickFiles(
                                          type: FileType.custom,
                                          allowedExtensions: const ['mp4', 'mov', 'webm', 'm4v'],
                                          withData: true,
                                        );
                                        if (picked == null || picked.files.isEmpty || picked.files.first.bytes == null) return;
                                        setModal(() {
                                          uploadingVid = true;
                                          modalVidMsg = 'Validando duración (≤ 10s) y subiendo...';
                                        });
                                        try {
                                          final up = await widget.api.uploadCustomReelVideo(
                                            brandId: b['id'].toString(),
                                            bytes: picked.files.first.bytes!,
                                            fileName: picked.files.first.name,
                                            dateKey: dateKey,
                                          );
                                          setModal(() {
                                            customReelVid = up['customReelVideo'] is Map
                                                ? Map<String, dynamic>.from(up['customReelVideo'] as Map)
                                                : null;
                                            modalVidMsg = '✓ Video listo para $dateKey.';
                                          });
                                        } catch (e) {
                                          setModal(() => modalVidMsg = e.toString());
                                        } finally {
                                          setModal(() => uploadingVid = false);
                                        }
                                      },
                                icon: const Icon(CupertinoIcons.videocam_fill, size: 15),
                                label: Text(uploadingVid ? 'Subiendo...' : 'Subir video (≤ 10s)', style: const TextStyle(fontSize: 12)),
                              ),
                            ),
                            if (customReelVid != null) ...[
                              const SizedBox(width: 8),
                              TextButton(
                                onPressed: uploadingVid
                                    ? null
                                    : () async {
                                        await widget.api.deleteCustomReelVideo(b['id'].toString(), dateKey: dateKey);
                                        setModal(() {
                                          customReelVid = null;
                                          modalVidMsg = 'Video personalizado quitado.';
                                        });
                                      },
                                child: const Text('Quitar', style: TextStyle(color: TrimixColors.danger, fontSize: 12)),
                              ),
                            ],
                          ],
                        ),
                        if (modalVidMsg.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(modalVidMsg, style: const TextStyle(fontSize: 11.5, color: TrimixColors.pinkDeep)),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: logoVariant,
                          decoration: const InputDecoration(labelText: 'Logo'),
                          items: const [
                            DropdownMenuItem(value: 'auto', child: Text('Auto')),
                            DropdownMenuItem(value: 'light', child: Text('Claro')),
                            DropdownMenuItem(value: 'dark', child: Text('Oscuro')),
                            DropdownMenuItem(value: 'none', child: Text('Sin logo')),
                          ],
                          onChanged: (v) {
                            if (v != null) setModal(() => logoVariant = v);
                          },
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: colorMode,
                          decoration: const InputDecoration(labelText: 'Paleta'),
                          items: const [
                            DropdownMenuItem(value: 'original', child: Text('Original')),
                            DropdownMenuItem(value: 'random', child: Text('Random Pro')),
                          ],
                          onChanged: (v) {
                            if (v != null) setModal(() => colorMode = v);
                          },
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  TrimixGradientButton(
                    label: 'Guardar cambios de este día',
                    icon: CupertinoIcons.checkmark_alt_circle_fill,
                    onPressed: () async {
                      final plan = buildPlan();
                      Navigator.pop(ctx2);
                      setState(() => _busy = true);
                      try {
                        await widget.api.saveCalendarDayPlan(
                          b['id'].toString(),
                          dateKey: dateKey,
                          dayOffset: dayOffset,
                          dayPlan: plan,
                        );
                        await widget.onRefresh();
                        final fresh = await widget.api.getCalendarDayPreview(b['id'].toString(), dayOffset);
                        if (mounted) {
                          setState(() {
                            _expandedDayData = fresh;
                            _msg = '✓ Día $dateKey guardado completamente.';
                          });
                        }
                      } catch (e) {
                        if (mounted) setState(() => _msg = e.toString());
                      } finally {
                        if (mounted) setState(() => _busy = false);
                      }
                    },
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: () async {
                      final plan = buildPlan();
                      Navigator.pop(ctx2);
                      await _replicateDayPhilosophyToMonth(d, overridePlan: plan);
                    },
                    icon: const Icon(CupertinoIcons.sparkles, size: 16),
                    label: const Text('Replicar formato y filosofía al resto del mes (IA gratis)'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }
}
