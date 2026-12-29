import 'dart:async';
import 'dart:ui';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class FullscreenFlyerEditorResult {
  final String format;
  final String templateId;
  final String logoVariant;
  final double logoScale;
  final double fontScale;
  final Map<String, double> textSizes;
  final String colorMode;
  final String colorFreq;
  final String colorFill;
  final int seedSalt;
  final int prodImgX;
  final int prodImgY;
  final int prodImgSizePct;
  final String prodImgFrameMode;
  final String prodImgWrapMode;
  final int prodImgBorderWidth;
  final int prodImgBorderRadius;
  final String prodImgBorderColor;

  const FullscreenFlyerEditorResult({
    required this.format,
    required this.templateId,
    required this.logoVariant,
    required this.logoScale,
    required this.fontScale,
    required this.textSizes,
    required this.colorMode,
    required this.colorFreq,
    required this.colorFill,
    required this.seedSalt,
    required this.prodImgX,
    required this.prodImgY,
    required this.prodImgSizePct,
    required this.prodImgFrameMode,
    required this.prodImgWrapMode,
    required this.prodImgBorderWidth,
    required this.prodImgBorderRadius,
    required this.prodImgBorderColor,
  });
}

/// Estudio interactivo en pantalla completa (Historias 9:16 y Posts 1:1) con:
/// - Barra de herramientas flotante transparente (estilo GitHub Mobile) que no bloquea el diseño.
/// - Presión de 2 segundos sobre la imagen del producto para agarrarla y arrastrarla libremente.
/// - Envolvente "Ajuste estrecho" (contenido pegado a la imagen) o "Al frente" (delante de los elementos).
class FullscreenFlyerEditor extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic> activeBrand;
  final List<Map<String, dynamic>> templates;
  final List<Map<String, String>> textSlots;
  final String initialFormat;
  final String initialTemplateId;
  final String logoVariant;
  final double logoScale;
  final double fontScale;
  final Map<String, double> textSizes;
  final String colorMode;
  final String colorFreq;
  final String colorFill;
  final List<String> gradientColors;
  final int seedSalt;
  final int prodImgX;
  final int prodImgY;
  final int prodImgSizePct;
  final String prodImgFrameMode;
  final String prodImgWrapMode;
  final int prodImgBorderWidth;
  final int prodImgBorderRadius;
  final String prodImgBorderColor;
  final Future<void> Function() onRefreshBrand;

  const FullscreenFlyerEditor({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.templates,
    required this.textSlots,
    required this.initialFormat,
    required this.initialTemplateId,
    required this.logoVariant,
    required this.logoScale,
    required this.fontScale,
    required this.textSizes,
    required this.colorMode,
    required this.colorFreq,
    required this.colorFill,
    required this.gradientColors,
    required this.seedSalt,
    required this.prodImgX,
    required this.prodImgY,
    required this.prodImgSizePct,
    required this.prodImgFrameMode,
    required this.prodImgWrapMode,
    required this.prodImgBorderWidth,
    required this.prodImgBorderRadius,
    required this.prodImgBorderColor,
    required this.onRefreshBrand,
  });

  @override
  State<FullscreenFlyerEditor> createState() => _FullscreenFlyerEditorState();
}

class _FullscreenFlyerEditorState extends State<FullscreenFlyerEditor> with SingleTickerProviderStateMixin {
  static const List<Map<String, dynamic>> _borderColorChoices = [
    {'hex': '#ffffff', 'label': 'Blanco', 'color': Color(0xFFFFFFFF)},
    {'hex': '#0f172a', 'label': 'Negro', 'color': Color(0xFF0F172A)},
    {'hex': '#ec4899', 'label': 'Rosa', 'color': Color(0xFFEC4899)},
    {'hex': '#f59e0b', 'label': 'Dorado', 'color': Color(0xFFF59E0B)},
    {'hex': '#8b5cf6', 'label': 'Violeta', 'color': Color(0xFF8B5CF6)},
  ];

  late String _format;
  late String _templateId;
  late String _logoVariant;
  late double _logoScale;
  late double _fontScale;
  late Map<String, double> _textSizes;
  late String _colorMode;
  late String _colorFreq;
  late String _colorFill;
  late int _seedSalt;
  late int _prodImgX;
  late int _prodImgY;
  late int _prodImgSizePct;
  late String _prodImgFrameMode;
  late String _prodImgWrapMode;
  late int _prodImgBorderWidth;
  late int _prodImgBorderRadius;
  late String _prodImgBorderColor;

  bool _hasProductPhoto = false;
  String _activePhotoProductId = '';
  String _activeTool = '';
  String _previewUrl = '';
  bool _previewLoading = false;
  int _rev = 1;
  Timer? _debounce;

  // Estado de presión de 2 segundos para agarrar y mover la imagen
  bool _photoGrabbed = false;
  bool _draggingNow = false;
  Timer? _holdTimer;
  Offset? _holdOrigin;
  Offset? _holdRingPos;
  late AnimationController _holdRingCtrl;

  @override
  void initState() {
    super.initState();
    _format = widget.initialFormat;
    _templateId = widget.initialTemplateId;
    _logoVariant = widget.logoVariant;
    _logoScale = widget.logoScale;
    _fontScale = widget.fontScale;
    _textSizes = Map<String, double>.from(widget.textSizes);
    _colorMode = widget.colorMode;
    _colorFreq = widget.colorFreq;
    _colorFill = widget.colorFill;
    _seedSalt = widget.seedSalt;
    _prodImgX = widget.prodImgX;
    _prodImgY = widget.prodImgY;
    _prodImgSizePct = widget.prodImgSizePct;
    _prodImgFrameMode = widget.prodImgFrameMode;
    _prodImgWrapMode = widget.prodImgWrapMode;
    _prodImgBorderWidth = widget.prodImgBorderWidth;
    _prodImgBorderRadius = widget.prodImgBorderRadius;
    _prodImgBorderColor = widget.prodImgBorderColor;

    final prods = (widget.activeBrand['products'] as List<dynamic>?) ?? [];
    for (final p in prods) {
      if (p is Map && (p['imageUrl'] ?? '').toString().isNotEmpty) {
        _hasProductPhoto = true;
        _activePhotoProductId = (p['id'] ?? '').toString();
        break;
      }
    }

    _holdRingCtrl = AnimationController(vsync: this, duration: const Duration(seconds: 2));
    _triggerPreview(immediate: true);
  }

  @override
  void dispose() {
    _holdTimer?.cancel();
    _debounce?.cancel();
    _holdRingCtrl.dispose();
    super.dispose();
  }

  void _triggerPreview({bool immediate = false}) {
    _debounce?.cancel();
    void fire() {
      if (!mounted) return;
      _rev += 1;
      final rounded = <String, double>{};
      _textSizes.forEach((k, v) => rounded[k] = double.parse(v.toStringAsFixed(2)));
      final url = widget.api.buildLivePreviewImageUrl(
        templateId: _templateId,
        brandId: (widget.activeBrand['id'] ?? '').toString(),
        format: _format,
        logoVariant: _logoVariant,
        logoScale: _logoScale,
        fontScale: _fontScale,
        textSizes: rounded,
        colorMode: _colorMode,
        colorFreq: _colorFreq,
        colorFill: _colorFill,
        gradientColors: widget.gradientColors,
        seedSalt: _seedSalt,
        prodImgX: _prodImgX,
        prodImgY: _prodImgY,
        prodImgSizePct: _prodImgSizePct,
        prodImgFrameMode: _prodImgFrameMode,
        prodImgWrapMode: _prodImgWrapMode,
        prodImgBorderWidth: _prodImgBorderWidth,
        prodImgBorderRadius: _prodImgBorderRadius,
        prodImgBorderColor: _prodImgBorderColor,
        revision: _rev,
      );
      setState(() {
        _previewUrl = url;
        _previewLoading = true;
      });
    }

    if (immediate) {
      fire();
    } else {
      _debounce = Timer(const Duration(milliseconds: 260), fire);
    }
  }

  Future<void> _persistNow() async {
    final rounded = <String, double>{};
    _textSizes.forEach((k, v) => rounded[k] = double.parse(v.toStringAsFixed(2)));
    try {
      await widget.api.saveBrand({
        'id': widget.activeBrand['id'],
        'storyTemplateId': _templateId,
        'feedTemplateId': _templateId,
        'flyerStyleConfig': {
          'logoVariant': _logoVariant,
          'logoScale': double.parse(_logoScale.toStringAsFixed(2)),
          'fontScale': double.parse(_fontScale.toStringAsFixed(2)),
          'textSizes': rounded,
          'colorVariation': {
            'mode': _colorMode,
            'frequency': _colorFreq,
            'fillMode': _colorFill,
            'applyToReel': true,
            'gradientColors': widget.gradientColors,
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
    } catch (_) {}
  }

  void _cancelHold() {
    _holdTimer?.cancel();
    _holdTimer = null;
    _holdRingCtrl.stop();
    _holdRingCtrl.reset();
    if (_holdRingPos != null && mounted) {
      setState(() => _holdRingPos = null);
    }
  }

  void _onPointerDownCanvas(PointerDownEvent ev, Size stageSize) {
    if (!_hasProductPhoto) return;
    if (_photoGrabbed) {
      setState(() {
        _draggingNow = true;
        _prodImgX = ((ev.localPosition.dx / stageSize.width) * 100).round().clamp(8, 92);
        _prodImgY = ((ev.localPosition.dy / stageSize.height) * 100).round().clamp(10, 88);
      });
      return;
    }

    _holdOrigin = ev.localPosition;
    setState(() => _holdRingPos = ev.localPosition);
    _holdRingCtrl.forward(from: 0);
    _holdTimer?.cancel();
    _holdTimer = Timer(const Duration(seconds: 2), () {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      setState(() {
        _holdRingPos = null;
        _photoGrabbed = true;
        _draggingNow = true;
      });
    });
  }

  void _onPointerMoveCanvas(PointerMoveEvent ev, Size stageSize) {
    if (_photoGrabbed && _draggingNow) {
      setState(() {
        _prodImgX = ((ev.localPosition.dx / stageSize.width) * 100).round().clamp(8, 92);
        _prodImgY = ((ev.localPosition.dy / stageSize.height) * 100).round().clamp(10, 88);
      });
      return;
    }
    if (_holdTimer != null && _holdOrigin != null) {
      if ((ev.localPosition - _holdOrigin!).distance > 28) {
        _cancelHold();
      }
    }
  }

  void _onPointerUpCanvas() {
    _cancelHold();
    if (_draggingNow) {
      setState(() => _draggingNow = false);
      _triggerPreview(immediate: true);
      _persistNow();
    }
  }

  Future<void> _closeAndSave() async {
    await _persistNow();
    await widget.onRefreshBrand();
    if (!mounted) return;
    Navigator.of(context).pop(
      FullscreenFlyerEditorResult(
        format: _format,
        templateId: _templateId,
        logoVariant: _logoVariant,
        logoScale: _logoScale,
        fontScale: _fontScale,
        textSizes: _textSizes,
        colorMode: _colorMode,
        colorFreq: _colorFreq,
        colorFill: _colorFill,
        seedSalt: _seedSalt,
        prodImgX: _prodImgX,
        prodImgY: _prodImgY,
        prodImgSizePct: _prodImgSizePct,
        prodImgFrameMode: _prodImgFrameMode,
        prodImgWrapMode: _prodImgWrapMode,
        prodImgBorderWidth: _prodImgBorderWidth,
        prodImgBorderRadius: _prodImgBorderRadius,
        prodImgBorderColor: _prodImgBorderColor,
      ),
    );
  }

  Widget _glassPill({required Widget child, EdgeInsetsGeometry padding = const EdgeInsets.symmetric(horizontal: 10, vertical: 8), double radius = 24}) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 20, sigmaY: 20),
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            color: const Color(0xB8121622),
            borderRadius: BorderRadius.circular(radius),
            border: Border.all(color: Colors.white.withValues(alpha: 0.18), width: 1),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.36),
                blurRadius: 24,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: child,
        ),
      ),
    );
  }

  Widget _buildFloatingDrawer() {
    if (_activeTool.isEmpty) return const SizedBox.shrink();

    Widget content;
    if (_activeTool == 'photo') {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader('Foto de producto (mantén 2s para mover)'),
          Text('Tamaño de imagen: $_prodImgSizePct%', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
          Slider(
            value: _prodImgSizePct.toDouble(),
            min: 16,
            max: 72,
            divisions: 28,
            activeColor: TrimixColors.pink,
            onChanged: (v) => setState(() => _prodImgSizePct = v.round()),
            onChangeEnd: (_) {
              _triggerPreview(immediate: true);
              _persistNow();
            },
          ),
          const Text('Ajuste con el contenido:', style: TextStyle(color: Colors.white70, fontSize: 11.5, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: _darkPillChoice(
                  label: 'Ajuste estrecho',
                  selected: _prodImgWrapMode != 'front',
                  onTap: () {
                    setState(() => _prodImgWrapMode = 'tight');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _darkPillChoice(
                  label: 'Al frente',
                  selected: _prodImgWrapMode == 'front',
                  onTap: () {
                    setState(() => _prodImgWrapMode = 'front');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          const Text('Marco de la imagen:', style: TextStyle(color: Colors.white70, fontSize: 11.5, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: _darkPillChoice(
                  label: 'Con marco',
                  selected: _prodImgFrameMode == 'framed',
                  onTap: () {
                    setState(() => _prodImgFrameMode = 'framed');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _darkPillChoice(
                  label: 'Difuminado',
                  selected: _prodImgFrameMode == 'feathered',
                  onTap: () {
                    setState(() => _prodImgFrameMode = 'feathered');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _darkPillChoice(
                  label: 'Sin marco',
                  selected: _prodImgFrameMode == 'none',
                  onTap: () {
                    setState(() => _prodImgFrameMode = 'none');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
            ],
          ),
          if (_prodImgFrameMode == 'framed') ...[
            const SizedBox(height: 8),
            Text('Grosor del borde: ${_prodImgBorderWidth}px', style: const TextStyle(color: Colors.white, fontSize: 12)),
            Slider(
              value: _prodImgBorderWidth.toDouble(),
              min: 0,
              max: 24,
              divisions: 24,
              activeColor: TrimixColors.pink,
              onChanged: (v) => setState(() => _prodImgBorderWidth = v.round()),
              onChangeEnd: (_) {
                _triggerPreview(immediate: true);
                _persistNow();
              },
            ),
            Wrap(
              spacing: 8,
              children: [
                for (final bc in _borderColorChoices)
                  GestureDetector(
                    onTap: () {
                      setState(() => _prodImgBorderColor = bc['hex'] as String);
                      _triggerPreview(immediate: true);
                      _persistNow();
                    },
                    child: Container(
                      width: 26,
                      height: 26,
                      decoration: BoxDecoration(
                        color: bc['color'] as Color,
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: _prodImgBorderColor == bc['hex'] ? TrimixColors.pink : Colors.white54,
                          width: _prodImgBorderColor == bc['hex'] ? 2.5 : 1,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ],
          if (_prodImgFrameMode != 'feathered') ...[
            const SizedBox(height: 6),
            Text('Esquinas redondeadas: $_prodImgBorderRadius%', style: const TextStyle(color: Colors.white, fontSize: 12)),
            Slider(
              value: _prodImgBorderRadius.toDouble(),
              min: 0,
              max: 50,
              divisions: 25,
              activeColor: TrimixColors.violet,
              onChanged: (v) => setState(() => _prodImgBorderRadius = v.round()),
              onChangeEnd: (_) {
                _triggerPreview(immediate: true);
                _persistNow();
              },
            ),
          ],
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              FilledButton.tonalIcon(
                onPressed: () async {
                  final prods = (widget.activeBrand['products'] as List<dynamic>?) ?? [];
                  final targetId = _activePhotoProductId.isNotEmpty
                      ? _activePhotoProductId
                      : (prods.isNotEmpty ? (prods.first['id'] ?? '').toString() : '');
                  if (targetId.isEmpty) return;
                  final chosen = await showTrimixMediaLibrarySheet(
                    context,
                    api: widget.api,
                    title: 'Biblioteca de Imágenes',
                    selectMode: true,
                  );
                  if (chosen != null && chosen.isNotEmpty) {
                    await widget.api.assignLibraryImageToProduct(widget.activeBrand['id'].toString(), targetId, chosen);
                    await widget.onRefreshBrand();
                    setState(() {
                      _hasProductPhoto = true;
                      _activePhotoProductId = targetId;
                    });
                    _triggerPreview(immediate: true);
                  }
                },
                icon: const Icon(CupertinoIcons.folder, size: 14),
                label: const Text('Biblioteca', style: TextStyle(fontSize: 11.5)),
              ),
              if (_hasProductPhoto && _activePhotoProductId.isNotEmpty)
                TextButton.icon(
                  style: TextButton.styleFrom(foregroundColor: const Color(0xFFFCA5A5)),
                  onPressed: () async {
                    await widget.api.deleteProductImage(widget.activeBrand['id'].toString(), _activePhotoProductId);
                    await widget.onRefreshBrand();
                    setState(() {
                      _hasProductPhoto = false;
                      _photoGrabbed = false;
                    });
                    _triggerPreview(immediate: true);
                  },
                  icon: const Icon(CupertinoIcons.trash, size: 14),
                  label: const Text('Quitar foto', style: TextStyle(fontSize: 11.5)),
                ),
            ],
          ),
        ],
      );
    } else if (_activeTool == 'text') {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader(
            'Tamaños de textos (${widget.textSlots.length})',
            extraAction: TextButton(
              onPressed: () {
                setState(() {
                  _fontScale = 1.0;
                  _textSizes = _textSizes.map((k, _) => MapEntry(k, 1.0));
                });
                _triggerPreview(immediate: true);
                _persistNow();
              },
              child: const Text('100%', style: TextStyle(color: TrimixColors.pink, fontSize: 11.5)),
            ),
          ),
          Text('Escala general: ${(_fontScale * 100).round()}%', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
          Slider(
            value: _fontScale,
            min: 0.65,
            max: 1.65,
            divisions: 20,
            activeColor: TrimixColors.pink,
            onChanged: (v) => setState(() => _fontScale = v),
            onChangeEnd: (_) {
              _triggerPreview(immediate: true);
              _persistNow();
            },
          ),
          for (final s in widget.textSlots) ...[
            Text('${s['label']}: ${((_textSizes[s['id']!] ?? 1.0) * 100).round()}%', style: const TextStyle(color: Colors.white70, fontSize: 11.5)),
            Slider(
              value: (_textSizes[s['id']!] ?? 1.0).clamp(0.55, 1.85),
              min: 0.55,
              max: 1.85,
              divisions: 26,
              activeColor: TrimixColors.violet,
              onChanged: (v) => setState(() => _textSizes[s['id']!] = v),
              onChangeEnd: (_) {
                _triggerPreview(immediate: true);
                _persistNow();
              },
            ),
          ],
        ],
      );
    } else if (_activeTool == 'colors') {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader('Colores y degradados'),
          Row(
            children: [
              Expanded(
                child: _darkPillChoice(
                  label: 'Original',
                  selected: _colorMode != 'random',
                  onTap: () {
                    setState(() => _colorMode = 'original');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _darkPillChoice(
                  label: '48 paletas Pro',
                  selected: _colorMode == 'random',
                  onTap: () {
                    setState(() => _colorMode = 'random');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          const Text('Acabado:', style: TextStyle(color: Colors.white70, fontSize: 11.5, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: _darkPillChoice(
                  label: 'Color → color',
                  selected: _colorFill == 'gradient',
                  onTap: () {
                    setState(() => _colorFill = 'gradient');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _darkPillChoice(
                  label: 'Color → transp.',
                  selected: _colorFill == 'gradient_transparent',
                  onTap: () {
                    setState(() => _colorFill = 'gradient_transparent');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _darkPillChoice(
                  label: 'Color fijo',
                  selected: _colorFill == 'solid',
                  onTap: () {
                    setState(() => _colorFill = 'solid');
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
              ),
            ],
          ),
          if (_colorMode == 'random') ...[
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: TrimixColors.pink),
                onPressed: () {
                  setState(() => _seedSalt += 1);
                  _triggerPreview(immediate: true);
                },
                icon: const Icon(CupertinoIcons.sparkles, size: 15),
                label: const Text('Probar otra paleta aleatoria', style: TextStyle(fontSize: 12)),
              ),
            ),
          ],
        ],
      );
    } else if (_activeTool == 'logo') {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader('Logo en el diseño'),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final opt in const [
                ('auto', 'Auto'),
                ('light', 'Light'),
                ('dark', 'Dark'),
                ('none', 'Sin logo'),
              ])
                _darkPillChoice(
                  label: opt.$2,
                  selected: _logoVariant == opt.$1,
                  onTap: () {
                    setState(() => _logoVariant = opt.$1);
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                ),
            ],
          ),
          const SizedBox(height: 10),
          Text('Tamaño del logo: ${(_logoScale * 100).round()}%', style: const TextStyle(color: Colors.white, fontSize: 12)),
          Slider(
            value: _logoScale,
            min: 0.6,
            max: 1.8,
            divisions: 24,
            activeColor: TrimixColors.pink,
            onChanged: (v) => setState(() => _logoScale = v),
            onChangeEnd: (_) {
              _triggerPreview(immediate: true);
              _persistNow();
            },
          ),
        ],
      );
    } else {
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          _drawerHeader('Cambiar plantilla en vivo'),
          SizedBox(
            height: 92,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: widget.templates.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (_, idx) {
                final t = widget.templates[idx];
                final id = t['id'].toString();
                final sel = id == _templateId;
                return GestureDetector(
                  onTap: () {
                    setState(() => _templateId = id);
                    _triggerPreview(immediate: true);
                    _persistNow();
                  },
                  child: Container(
                    width: 78,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: sel ? TrimixColors.pink : Colors.white24, width: sel ? 2.2 : 1),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        Image.network(
                          widget.api.resolveUrl((t['thumbFeedUrl'] ?? '').toString()),
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => Container(color: const Color(0xFF1E293B)),
                        ),
                        Positioned(
                          bottom: 0,
                          left: 0,
                          right: 0,
                          child: Container(
                            color: Colors.black.withValues(alpha: 0.65),
                            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                            child: Text(
                              (t['name'] ?? id).toString(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w600),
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
      );
    }

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: _glassPill(
        radius: 20,
        padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 235),
          child: SingleChildScrollView(child: content),
        ),
      ),
    );
  }

  Widget _drawerHeader(String title, {Widget? extraAction}) {
    return Row(
      children: [
        Expanded(
          child: Text(title, style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w700)),
        ),
        if (extraAction != null) extraAction,
        IconButton(
          visualDensity: VisualDensity.compact,
          onPressed: () => setState(() => _activeTool = ''),
          icon: const Icon(CupertinoIcons.chevron_down, color: Colors.white70, size: 17),
        ),
      ],
    );
  }

  Widget _darkPillChoice({required String label, required bool selected, required VoidCallback onTap}) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: selected ? TrimixColors.pink : Colors.white.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? TrimixColors.pink : Colors.white24),
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            color: Colors.white,
            fontSize: 11.5,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
      ),
    );
  }

  Widget _dockButton(String toolId, IconData icon, String label) {
    final active = _activeTool == toolId;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _activeTool = active ? '' : toolId),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: const EdgeInsets.symmetric(vertical: 7),
          decoration: BoxDecoration(
            color: active ? TrimixColors.pink.withValues(alpha: 0.88) : Colors.transparent,
            borderRadius: BorderRadius.circular(18),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 20, color: Colors.white),
              const SizedBox(height: 3),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: active ? Colors.white : Colors.white.withValues(alpha: 0.88),
                  fontSize: 10.5,
                  fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final padTop = MediaQuery.paddingOf(context).top;
    final padBottom = MediaQuery.paddingOf(context).bottom;
    final isStory = _format != 'feed';

    return Scaffold(
      backgroundColor: const Color(0xFF090B12),
      body: Stack(
        fit: StackFit.expand,
        children: [
          // 1. Lienzo en pantalla completa (Historia 9:16 o Post 1:1)
          Positioned.fill(
            child: Padding(
              padding: EdgeInsets.fromLTRB(10, padTop + 62, 10, padBottom + 86),
              child: Center(
                child: AspectRatio(
                  aspectRatio: isStory ? (9 / 16) : 1.0,
                  child: LayoutBuilder(
                    builder: (_, constraints) {
                      final stageSize = Size(constraints.maxWidth, constraints.maxHeight);
                      final boxW = (stageSize.width * _prodImgSizePct / 100.0).clamp(44.0, stageSize.width * 0.80);
                      final boxH = isStory ? boxW.clamp(44.0, stageSize.height * 0.48) : boxW;
                      final boxLeft = (stageSize.width * _prodImgX / 100.0) - (boxW / 2);
                      final boxTop = (stageSize.height * _prodImgY / 100.0) - (boxH / 2);

                      return Listener(
                        onPointerDown: (e) => _onPointerDownCanvas(e, stageSize),
                        onPointerMove: (e) => _onPointerMoveCanvas(e, stageSize),
                        onPointerUp: (_) => _onPointerUpCanvas(),
                        onPointerCancel: (_) => _onPointerUpCanvas(),
                        child: Container(
                          decoration: BoxDecoration(
                            color: const Color(0xFF0F172A),
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(
                              color: _photoGrabbed ? TrimixColors.pink : Colors.white.withValues(alpha: 0.16),
                              width: _photoGrabbed ? 2 : 1,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.55),
                                blurRadius: 32,
                                offset: const Offset(0, 12),
                              ),
                            ],
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              if (_previewUrl.isNotEmpty)
                                Image.network(
                                  _previewUrl,
                                  fit: BoxFit.cover,
                                  gaplessPlayback: true,
                                  frameBuilder: (_, child, frame, __) {
                                    if (frame != null && _previewLoading) {
                                      WidgetsBinding.instance.addPostFrameCallback((_) {
                                        if (mounted && _previewLoading) {
                                          setState(() => _previewLoading = false);
                                        }
                                      });
                                    }
                                    return child;
                                  },
                                  errorBuilder: (_, __, ___) {
                                    if (_previewLoading) {
                                      WidgetsBinding.instance.addPostFrameCallback((_) {
                                        if (mounted && _previewLoading) {
                                          setState(() => _previewLoading = false);
                                        }
                                      });
                                    }
                                    return const Center(
                                      child: TrimixBrandEmblem(size: 56),
                                    );
                                  },
                                ),

                              // Marco interactivo de la foto del producto (guía sutil o resaltado al agarrarla)
                              if (_hasProductPhoto)
                                Positioned(
                                  left: boxLeft,
                                  top: boxTop,
                                  width: boxW,
                                  height: boxH,
                                  child: IgnorePointer(
                                    child: AnimatedContainer(
                                      duration: const Duration(milliseconds: 140),
                                      decoration: BoxDecoration(
                                        borderRadius: BorderRadius.circular(14),
                                        border: Border.all(
                                          color: _photoGrabbed
                                              ? TrimixColors.pink
                                              : Colors.white.withValues(alpha: 0.42),
                                          width: _photoGrabbed ? 2.5 : 1.2,
                                        ),
                                        color: _photoGrabbed
                                            ? TrimixColors.pink.withValues(alpha: 0.14)
                                            : Colors.transparent,
                                      ),
                                      alignment: Alignment.topCenter,
                                      padding: const EdgeInsets.only(top: 5),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: _photoGrabbed
                                              ? TrimixColors.pink
                                              : Colors.black.withValues(alpha: 0.58),
                                          borderRadius: BorderRadius.circular(999),
                                        ),
                                        child: Text(
                                          _photoGrabbed
                                              ? '✥ Tomada ($_prodImgX%, $_prodImgY%)'
                                              : 'Mantén 2s para mover',
                                          style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w700),
                                        ),
                                      ),
                                    ),
                                  ),
                                ),

                              // Anillo de progreso circular durante la presión de 2 segundos
                              if (_holdRingPos != null)
                                Positioned(
                                  left: _holdRingPos!.dx - 28,
                                  top: _holdRingPos!.dy - 28,
                                  width: 56,
                                  height: 56,
                                  child: IgnorePointer(
                                    child: AnimatedBuilder(
                                      animation: _holdRingCtrl,
                                      builder: (_, __) => Container(
                                        decoration: BoxDecoration(
                                          color: Colors.black.withValues(alpha: 0.55),
                                          shape: BoxShape.circle,
                                        ),
                                        padding: const EdgeInsets.all(6),
                                        child: CircularProgressIndicator(
                                          value: _holdRingCtrl.value,
                                          strokeWidth: 4,
                                          color: TrimixColors.pink,
                                          backgroundColor: Colors.white24,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),

                              if (_previewLoading)
                                Container(
                                  color: Colors.black.withValues(alpha: 0.28),
                                  alignment: Alignment.center,
                                  child: const TrimixPulseLoader(label: '', size: 42),
                                ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
            ),
          ),

          // 2. Barra superior flotante transparente (Formato Historia 9:16 / Post 1:1 + Fijar + Listo)
          Positioned(
            top: padTop + 8,
            left: 12,
            right: 12,
            child: _glassPill(
              radius: 20,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              child: Row(
                children: [
                  _darkPillChoice(
                    label: '9:16',
                    selected: isStory,
                    onTap: () {
                      setState(() => _format = 'story');
                      _triggerPreview(immediate: true);
                    },
                  ),
                  const SizedBox(width: 5),
                  _darkPillChoice(
                    label: '1:1',
                    selected: !isStory,
                    onTap: () {
                      setState(() => _format = 'feed');
                      _triggerPreview(immediate: true);
                    },
                  ),
                  const Spacer(),
                  if (_photoGrabbed) ...[
                    FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: TrimixColors.ok,
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        minimumSize: const Size(0, 32),
                      ),
                      onPressed: () {
                        setState(() {
                          _photoGrabbed = false;
                          _draggingNow = false;
                        });
                        _triggerPreview(immediate: true);
                        _persistNow();
                      },
                      child: const Text('✓ Fijar foto', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700)),
                    ),
                    const SizedBox(width: 6),
                  ],
                  FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: Colors.white,
                      foregroundColor: TrimixColors.ink,
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                      minimumSize: const Size(0, 32),
                    ),
                    onPressed: _closeAndSave,
                    child: const Text('Listo', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  ),
                ],
              ),
            ),
          ),

          // 3. Panel flotante semitransparente de herramienta activa + Barra flotante estilo GitHub Mobile
          Positioned(
            left: 0,
            right: 0,
            bottom: (padBottom > 0 ? padBottom * 0.55 : 10.0) + 6,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                _buildFloatingDrawer(),
                if (_activeTool.isNotEmpty) const SizedBox(height: 10),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  child: _glassPill(
                    radius: 26,
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    child: Row(
                      children: [
                        _dockButton('photo', CupertinoIcons.photo, 'Foto'),
                        _dockButton('text', CupertinoIcons.textformat_size, 'Textos'),
                        _dockButton('colors', CupertinoIcons.color_filter, 'Colores'),
                        _dockButton('logo', CupertinoIcons.sparkles, 'Logo'),
                        _dockButton('template', CupertinoIcons.square_grid_2x2, 'Plantilla'),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
