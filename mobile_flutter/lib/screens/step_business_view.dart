import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class StepBusinessView extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? activeBrand;
  final Future<void> Function() onRefresh;
  final VoidCallback onBack;
  final VoidCallback onNext;

  const StepBusinessView({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.onRefresh,
    required this.onBack,
    required this.onNext,
  });

  @override
  State<StepBusinessView> createState() => _StepBusinessViewState();
}

class _StepBusinessViewState extends State<StepBusinessView> {
  final _sourceCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _webCtrl = TextEditingController();
  final _waCtrl = TextEditingController();

  bool _useWeb = true;
  bool _usePdf = true;
  bool _busy = false;
  bool _dirty = false;
  String _statusMsg = '';
  String _loadedBrandId = '';
  List<PlatformFile> _pendingPdfs = [];

  @override
  void initState() {
    super.initState();
    _syncFromBrand(widget.activeBrand);
    for (final c in [_sourceCtrl, _nameCtrl, _webCtrl, _waCtrl]) {
      c.addListener(_markDirty);
    }
  }

  void _markDirty() {
    if (!_dirty && mounted) setState(() => _dirty = true);
  }

  Future<void> _resetTab() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.resetBrandTab(b['id'].toString(), 'business');
      await widget.onRefresh();
      if (mounted) {
        _syncFromBrand(widget.activeBrand);
        setState(() {
          _dirty = false;
          _statusMsg = 'Pestaña Negocio reestablecida a valores de fábrica post-análisis.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _statusMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _discardChanges() {
    _syncFromBrand(widget.activeBrand);
    setState(() {
      _dirty = false;
      _statusMsg = 'Cambios descartados.';
    });
  }

  @override
  void didUpdateWidget(covariant StepBusinessView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.activeBrand?['id'] != _loadedBrandId) {
      _syncFromBrand(widget.activeBrand);
    }
  }

  void _syncFromBrand(Map<String, dynamic>? b) {
    if (b == null) return;
    _loadedBrandId = (b['id'] ?? '').toString();
    final name = (b['name'] ?? '').toString();
    final web = (b['website'] ?? '').toString();
    final wa = (b['whatsapp'] ?? '').toString();
    _nameCtrl.text = name == 'Tu Marca Aquí' ? '' : name;
    _webCtrl.text = web == 'tumarca.cl' ? '' : web;
    _waCtrl.text = wa == '+56 9 0000 0000' ? '' : wa;
    _sourceCtrl.text = (b['analysisSourceUrl'] ?? _webCtrl.text).toString();
    final opts = (b['analysisOptions'] as Map<String, dynamic>?) ?? {};
    _useWeb = opts['useWeb'] != false;
    _usePdf = opts['usePdf'] != false;
    _dirty = false;
  }

  @override
  void dispose() {
    _sourceCtrl.dispose();
    _nameCtrl.dispose();
    _webCtrl.dispose();
    _waCtrl.dispose();
    super.dispose();
  }

  Future<void> _persistSources() async {
    final b = widget.activeBrand;
    if (b == null) return;
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'analysisOptions': {'useWeb': _useWeb, 'usePdf': _usePdf},
      });
    } catch (_) {}
  }

  Future<void> _pickPdfs() async {
    final res = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf'],
      allowMultiple: true,
      withData: true,
    );
    if (res == null || res.files.isEmpty) return;
    setState(() {
      _pendingPdfs = res.files.where((f) => f.bytes != null).toList();
      _statusMsg = '${_pendingPdfs.length} PDF(s) seleccionados. Pulsa "Analizar negocio" para procesarlos.';
    });
  }

  Future<void> _analyzeBusiness() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _busy = true;
      _statusMsg = 'Analizando tu negocio...';
    });
    try {
      await _persistSources();
      if (_usePdf && _pendingPdfs.isNotEmpty) {
        for (int i = 0; i < _pendingPdfs.length; i++) {
          final f = _pendingPdfs[i];
          setState(() => _statusMsg = 'Analizando PDF ${i + 1}/${_pendingPdfs.length}: ${f.name}...');
          await widget.api.uploadBrandPdf(
            brandId: b['id'].toString(),
            bytes: f.bytes!,
            fileName: f.name,
          );
        }
        _pendingPdfs = [];
      }
      final hasDocs = ((b['businessDocs'] as List?)?.isNotEmpty ?? false) || _usePdf;
      if (_useWeb || hasDocs) {
        setState(() => _statusMsg = 'Consolidando productos y calendario para esta página...');
        await widget.api.analyzeBusiness(
          brandId: b['id'].toString(),
          source: _sourceCtrl.text.trim(),
          whatsapp: _waCtrl.text.trim(),
          useWeb: _useWeb,
          usePdf: _usePdf,
        );
      }
      await widget.onRefresh();
      setState(() => _statusMsg = '¡Negocio analizado con éxito! Productos y temas actualizados.');
    } catch (e) {
      setState(() => _statusMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _uploadLogo(String variant) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final res = await FilePicker.platform.pickFiles(type: FileType.image, withData: true);
    if (res == null || res.files.isEmpty || res.files.first.bytes == null) return;
    setState(() {
      _busy = true;
      _statusMsg = 'Guardando logo ${variant == 'dark' ? 'Dark (Noche)' : 'Light (Día)'} en esta página...';
    });
    try {
      await widget.api.uploadBrandLogo(
        brandId: b['id'].toString(),
        bytes: res.files.first.bytes!,
        fileName: res.files.first.name,
        variant: variant,
      );
      await widget.onRefresh();
      setState(() => _statusMsg = 'Logo ${variant == 'dark' ? 'Dark (Noche)' : 'Light (Día)'} guardado en esta página.');
    } catch (e) {
      setState(() => _statusMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveIdentity() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.saveBrand({
        'id': b['id'],
        'name': _nameCtrl.text.trim(),
        'website': _webCtrl.text.trim(),
        'whatsapp': _waCtrl.text.trim(),
        'analysisSourceUrl': _sourceCtrl.text.trim(),
        'analysisOptions': {'useWeb': _useWeb, 'usePdf': _usePdf},
      });
      await widget.onRefresh();
      setState(() {
        _dirty = false;
        _statusMsg = '✓ Cambios aplicados en Negocio para esta página.';
      });
    } catch (e) {
      setState(() => _statusMsg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final docs = (b?['businessDocs'] as List<dynamic>?) ?? [];
    final prods = (b?['products'] as List<dynamic>?) ?? [];
    final logoUrl = widget.api.resolveUrl((b?['logoUrl'] ?? '').toString());

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        TrimixSectionHeader(
          kicker: 'Paso 2 de 5',
          title: 'Analiza tu negocio y PDFs',
          subtitle: 'Activa tu web, sube uno o varios PDFs con tus productos y precios, o combina ambas fuentes.',
          trailing: TrimixResetTabButton(
            tabLabel: 'Negocio',
            busy: _busy,
            onConfirmedReset: _resetTab,
          ),
        ),

        // Fuentes complementarias (persisten inmediatamente por página)
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('Analizar tu página web y redes', style: TextStyle(fontWeight: FontWeight.w500)),
          subtitle: const Text('Revisamos automáticamente tu sitio y perfil conectado.', style: TextStyle(fontSize: 12)),
          value: _useWeb,
          onChanged: (v) {
            setState(() {
              _useWeb = v;
              _dirty = true;
            });
          },
        ),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('Subir PDFs con info del negocio', style: TextStyle(fontWeight: FontWeight.w500)),
          subtitle: const Text('Nuestra IA lee tus PDFs a profundidad y organiza tus temas por día.', style: TextStyle(fontSize: 12)),
          value: _usePdf,
          onChanged: (v) {
            setState(() {
              _usePdf = v;
              _dirty = true;
            });
          },
        ),

        if (_useWeb) ...[
          const SizedBox(height: 12),
          TextField(
            controller: _sourceCtrl,
            decoration: const InputDecoration(
              labelText: 'Sitio web o @instagram',
              hintText: 'https://tuempresa.cl',
              prefixIcon: Icon(CupertinoIcons.globe),
            ),
          ),
        ],

        if (_usePdf) ...[
          const SizedBox(height: 16),
          Row(
            children: [
              const Text('PDFs de esta página', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
              const SizedBox(width: 8),
              TrimixStatusChip(
                label: '${docs.length} PDF${docs.length == 1 ? '' : 's'}',
                color: docs.isNotEmpty ? TrimixColors.ok : TrimixColors.muted,
              ),
              const Spacer(),
              FilledButton.tonalIcon(
                onPressed: _busy ? null : _pickPdfs,
                icon: const Icon(CupertinoIcons.doc_on_doc, size: 16),
                label: Text(_pendingPdfs.isEmpty ? 'Elegir PDFs' : '${_pendingPdfs.length} listo(s)'),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (docs.isEmpty)
            const Text(
              'Sube uno o varios catálogos PDF. Quedan guardados solo en esta página.',
              style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
            )
          else
            ...docs.map((raw) {
              final d = raw as Map<String, dynamic>;
              final docId = (d['id'] ?? '').toString();
              final bid = (b?['id'] ?? '').toString();
              return Container(
                margin: const EdgeInsets.only(bottom: 8),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                decoration: BoxDecoration(
                  color: TrimixColors.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: TrimixColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(CupertinoIcons.doc_text_fill, size: 19, color: TrimixColors.pink),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                (d['fileName'] ?? 'catalogo.pdf').toString(),
                                style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                              Text(
                                '${d['numPages'] ?? 1} pág. · ${d['productsCount'] ?? 0} productos extraídos',
                                style: const TextStyle(fontSize: 11.8, color: TrimixColors.muted),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            visualDensity: VisualDensity.compact,
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          ),
                          onPressed: () {
                            final url = widget.api.buildBrandPdfUrl(bid, docId, download: false);
                            launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
                          },
                          icon: const Icon(CupertinoIcons.eye, size: 14),
                          label: const Text('Ver PDF', style: TextStyle(fontSize: 12)),
                        ),
                        const SizedBox(width: 6),
                        OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            visualDensity: VisualDensity.compact,
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          ),
                          onPressed: () {
                            final url = widget.api.buildBrandPdfUrl(bid, docId, download: true);
                            launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
                          },
                          icon: const Icon(CupertinoIcons.arrow_down_circle, size: 14),
                          label: const Text('Descargar', style: TextStyle(fontSize: 12)),
                        ),
                        const Spacer(),
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          tooltip: 'Eliminar PDF',
                          icon: const Icon(CupertinoIcons.trash, size: 17, color: TrimixColors.danger),
                          onPressed: _busy
                              ? null
                              : () async {
                                  setState(() => _busy = true);
                                  try {
                                    await widget.api.deleteBrandPdf(bid, docId);
                                    await widget.onRefresh();
                                  } finally {
                                    if (mounted) setState(() => _busy = false);
                                  }
                                },
                        ),
                      ],
                    ),
                  ],
                ),
              );
            }),
        ],

        const SizedBox(height: 16),
        TrimixGradientButton(
          label: (_useWeb && _usePdf)
              ? 'Analizar negocio (Página + PDF)'
              : _useWeb
                  ? 'Analizar negocio (Página)'
                  : 'Analizar negocio (PDF)',
          icon: CupertinoIcons.sparkles,
          loading: _busy,
          onPressed: (_useWeb || _usePdf) ? _analyzeBusiness : null,
        ),

        if (_statusMsg.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(_statusMsg, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep)),
        ],

        if (prods.isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(
            'Productos detectados (${prods.length})',
            style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5, color: TrimixColors.ink),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: prods.take(12).map((raw) {
              final p = raw as Map<String, dynamic>;
              return TrimixStatusChip(
                label: formatProductWithPrice(p),
                color: TrimixColors.inkSoft,
              );
            }).toList(),
          ),
        ],

        const SizedBox(height: 22),
        const Divider(height: 1, color: TrimixColors.border),
        const SizedBox(height: 18),

        // Identidad y logotipos (Light / Día y Dark / Noche) exclusivos por página
        const Text(
          'Identidad y logotipos (Light y Dark)',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: Container(
                width: 58,
                height: 58,
                color: Colors.white,
                child: Image.network(logoUrl, fit: BoxFit.contain, errorBuilder: (_, __, ___) => const Icon(Icons.image)),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    (b?['logoLightCustom'] == true || b?['logoCustom'] == true) ? 'Logo Light (Día) guardado' : 'Logo Light (Día)',
                    style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 13.5),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      OutlinedButton.icon(
                        onPressed: _busy ? null : () => _uploadLogo('light'),
                        icon: const Icon(CupertinoIcons.sun_max, size: 15),
                        label: const Text('Subir Light'),
                      ),
                      if (b?['logoLightCustom'] == true || b?['logoCustom'] == true) ...[
                        const SizedBox(width: 6),
                        TextButton(
                          onPressed: _busy
                              ? null
                              : () async {
                                  await widget.api.resetBrandLogo(b!['id'].toString(), variant: 'light');
                                  await widget.onRefresh();
                                },
                          child: const Text('Quitar'),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        TrimixCollapsibleCard(
          title: 'Logo Dark (Noche · fondos oscuros)',
          badge: b?['logoDarkCustom'] == true ? 'Guardado' : 'Opcional · Colapsado',
          badgeColor: b?['logoDarkCustom'] == true ? TrimixColors.ok : TrimixColors.muted,
          icon: CupertinoIcons.moon_stars,
          initiallyExpanded: b?['logoDarkCustom'] == true,
          child: Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: Container(
                    width: 54,
                    height: 54,
                    color: const Color(0xFF0F172A),
                    child: Image.network(
                      widget.api.resolveUrl((b?['logoDarkUrl'] ?? '').toString()),
                      fit: BoxFit.contain,
                      errorBuilder: (_, __, ___) => const Icon(Icons.nightlight_round, color: Colors.white70),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      OutlinedButton.icon(
                        onPressed: _busy ? null : () => _uploadLogo('dark'),
                        icon: const Icon(CupertinoIcons.moon_stars, size: 15),
                        label: const Text('Subir Dark'),
                      ),
                      if (b?['logoDarkCustom'] == true)
                        TextButton(
                          onPressed: _busy
                              ? null
                              : () async {
                                  await widget.api.resetBrandLogo(b!['id'].toString(), variant: 'dark');
                                  await widget.onRefresh();
                                },
                          child: const Text('Quitar'),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        TextField(
          controller: _nameCtrl,
          decoration: const InputDecoration(labelText: 'Nombre comercial'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _webCtrl,
          decoration: const InputDecoration(labelText: 'Sitio web', hintText: 'tuempresa.cl'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _waCtrl,
          decoration: const InputDecoration(labelText: 'WhatsApp', hintText: '+56 9 1234 5678'),
        ),
        const SizedBox(height: 12),
        Align(
          alignment: Alignment.centerLeft,
          child: OutlinedButton(
            onPressed: _busy ? null : _saveIdentity,
            child: const Text('Guardar identidad'),
          ),
        ),

        TrimixTabChangesBar(
          visible: _dirty,
          busy: _busy,
          label: 'Cambios sin aplicar en Negocio',
          onDiscard: _discardChanges,
          onApply: _saveIdentity,
        ),

        TrimixStepNavBar(
          onBack: widget.onBack,
          nextLabel: 'Siguiente: Temas',
          onNext: widget.onNext,
        ),
      ],
    );
  }
}
