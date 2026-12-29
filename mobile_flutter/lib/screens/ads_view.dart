import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class AdsView extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? activeBrand;
  final Future<void> Function() onRefresh;

  const AdsView({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.onRefresh,
  });

  @override
  State<AdsView> createState() => _AdsViewState();
}

class _AdsViewState extends State<AdsView> {
  bool _loading = false;
  bool _busy = false;
  bool _createExpanded = false;
  bool _adsConnected = false;
  String _loadedBrandId = '';
  String _feedback = '';
  Map<String, dynamic>? _requirements;

  List<Map<String, dynamic>> _adAccounts = [];
  String _selectedAccountId = '';
  List<Map<String, dynamic>> _activeAds = [];
  List<Map<String, dynamic>> _inactiveAds = [];

  final _nameCtrl = TextEditingController();
  final _budgetCtrl = TextEditingController(text: '5000');
  final _durationCtrl = TextEditingController(text: '7');
  final _headlineCtrl = TextEditingController();
  final _textCtrl = TextEditingController();
  final _urlCtrl = TextEditingController();
  String _objective = 'OUTCOME_TRAFFIC';
  String _initialStatus = 'PAUSED';

  @override
  void initState() {
    super.initState();
    _loadForBrand(widget.activeBrand);
  }

  @override
  void didUpdateWidget(covariant AdsView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.activeBrand?['id'] != _loadedBrandId) {
      _loadForBrand(widget.activeBrand);
    }
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _budgetCtrl.dispose();
    _durationCtrl.dispose();
    _headlineCtrl.dispose();
    _textCtrl.dispose();
    _urlCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadForBrand(Map<String, dynamic>? b) async {
    final bid = (b?['id'] ?? '').toString();
    _loadedBrandId = bid;
    if (bid.isEmpty) return;
    _urlCtrl.text = (b?['website'] ?? '').toString();
    setState(() => _loading = true);
    try {
      final res = await widget.api.listBrandAds(bid);
      if (!mounted) return;
      setState(() {
        _adsConnected = res['adsConnected'] == true;
        _requirements = res['requirements'] is Map
            ? Map<String, dynamic>.from(res['requirements'] as Map)
            : null;
        _adAccounts = ((res['adAccounts'] as List<dynamic>?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        _selectedAccountId = (res['adsConfig']?['adAccountId'] ?? '').toString();
        if (_selectedAccountId.isEmpty && _adAccounts.isNotEmpty) {
          _selectedAccountId = (_adAccounts.first['id'] ?? '').toString();
        }
        _activeAds = ((res['activeAds'] as List<dynamic>?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        _inactiveAds = ((res['inactiveAds'] as List<dynamic>?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
      });
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _connectMetaAds() async {
    final bid = _loadedBrandId;
    if (bid.isEmpty) return;
    setState(() => _busy = true);
    try {
      final url = await widget.api.getAdsOAuthStartUrl(bid, mobileChannel: !kIsWeb);
      if (url.isEmpty) throw Exception('No se pudo abrir autorización Meta Ads.');
      await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      if (mounted) {
        setState(() => _feedback = 'Autoriza Meta Ads y vuelve aquí, luego toca Actualizar.');
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _createAd() async {
    final bid = _loadedBrandId;
    final nm = _nameCtrl.text.trim();
    if (bid.isEmpty || nm.isEmpty) {
      setState(() => _feedback = 'Escribe un nombre para el anuncio.');
      return;
    }
    setState(() {
      _busy = true;
      _feedback = 'Creando anuncio...';
    });
    try {
      final res = await widget.api.createBrandAd(bid, {
        'name': nm,
        'objective': _objective,
        'dailyBudgetClp': int.tryParse(_budgetCtrl.text.trim()) ?? 5000,
        'durationDays': int.tryParse(_durationCtrl.text.trim()) ?? 7,
        'status': _initialStatus,
        'headline': _headlineCtrl.text.trim(),
        'primaryText': _textCtrl.text.trim(),
        'destinationUrl': _urlCtrl.text.trim(),
      });
      _nameCtrl.clear();
      _headlineCtrl.clear();
      _textCtrl.clear();
      _createExpanded = false;
      await _loadForBrand(widget.activeBrand);
      if (mounted) {
        setState(() {
          _feedback = res['syncedToMeta'] == true
              ? '✓ Anuncio creado y sincronizado con Meta Ads.'
              : '✓ Anuncio guardado en esta página (${res['metaNote'] ?? 'listo para Meta Ads'}).';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _toggleAd(Map<String, dynamic> ad) async {
    final bid = _loadedBrandId;
    final adId = (ad['id'] ?? '').toString();
    if (bid.isEmpty || adId.isEmpty) return;
    final nextStatus = ad['status'] == 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setState(() => _busy = true);
    try {
      await widget.api.setBrandAdStatus(bid, adId, nextStatus);
      await _loadForBrand(widget.activeBrand);
      if (mounted) {
        setState(() => _feedback = nextStatus == 'ACTIVE' ? '✓ Anuncio activado.' : '✓ Anuncio pausado.');
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _editAd(Map<String, dynamic> ad) async {
    final bid = _loadedBrandId;
    final adId = (ad['id'] ?? '').toString();
    if (bid.isEmpty || adId.isEmpty) return;
    final nameC = TextEditingController(text: (ad['name'] ?? '').toString());
    final budgetC = TextEditingController(text: (ad['dailyBudgetClp'] ?? 5000).toString());
    final durC = TextEditingController(text: (ad['durationDays'] ?? 7).toString());
    final headC = TextEditingController(text: (ad['headline'] ?? '').toString());
    final textC = TextEditingController(text: (ad['primaryText'] ?? '').toString());
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Editar anuncio'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: nameC, decoration: const InputDecoration(labelText: 'Nombre del anuncio')),
              const SizedBox(height: 8),
              TextField(controller: budgetC, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Valor / Presupuesto diario (CLP)')),
              const SizedBox(height: 8),
              TextField(controller: durC, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Duración (días)')),
              const SizedBox(height: 8),
              TextField(controller: headC, decoration: const InputDecoration(labelText: 'Titular')),
              const SizedBox(height: 8),
              TextField(controller: textC, maxLines: 2, decoration: const InputDecoration(labelText: 'Texto principal')),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      await widget.api.updateBrandAd(bid, adId, {
        'name': nameC.text.trim(),
        'dailyBudgetClp': int.tryParse(budgetC.text.trim()) ?? 5000,
        'durationDays': int.tryParse(durC.text.trim()) ?? 7,
        'headline': headC.text.trim(),
        'primaryText': textC.text.trim(),
      });
      await _loadForBrand(widget.activeBrand);
      if (mounted) setState(() => _feedback = '✓ Anuncio actualizado.');
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _disconnectMetaAds() async {
    final bid = _loadedBrandId;
    if (bid.isEmpty) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Desconectar anuncios'),
        content: const Text('¿Desconectar el administrador de anuncios de esta página?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: TrimixColors.danger),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Desconectar'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      await widget.api.disconnectBrandAds(bid);
      await _loadForBrand(widget.activeBrand);
      if (mounted) setState(() => _feedback = 'Administrador de anuncios desconectado.');
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _deleteAd(Map<String, dynamic> ad) async {
    final bid = _loadedBrandId;
    final adId = (ad['id'] ?? '').toString();
    final adName = (ad['name'] ?? 'Anuncio').toString();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Eliminar anuncio'),
        content: Text('¿Eliminar "$adName" definitivamente?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: TrimixColors.danger),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Eliminar'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      await widget.api.deleteBrandAd(bid, adId);
      await _loadForBrand(widget.activeBrand);
      if (mounted) setState(() => _feedback = 'Anuncio eliminado.');
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _buildAdCard(Map<String, dynamic> ad) {
    final isAct = ad['status'] == 'ACTIVE';
    final ins = (ad['insights'] as Map<String, dynamic>?) ?? {};
    final budget = ad['dailyBudgetClp'] ?? 5000;
    final durDays = ad['durationDays'] ?? 7;
    final currency = (ad['currency'] ?? 'CLP').toString();
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: isAct ? TrimixColors.ok.withValues(alpha: 0.06) : TrimixColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isAct ? TrimixColors.ok.withValues(alpha: 0.38) : TrimixColors.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  (ad['name'] ?? 'Anuncio').toString(),
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: TrimixColors.ink),
                ),
              ),
              TrimixStatusChip(
                label: isAct ? 'Activo' : 'Pausado',
                color: isAct ? TrimixColors.ok : TrimixColors.muted,
              ),
            ],
          ),
          if ((ad['headline'] ?? '').toString().isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(ad['headline'].toString(), style: const TextStyle(fontSize: 13, color: TrimixColors.inkSoft)),
          ],
          if ((ad['primaryText'] ?? '').toString().isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(ad['primaryText'].toString(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: TrimixColors.muted)),
          ],
          const SizedBox(height: 8),
          Wrap(
            spacing: 12,
            runSpacing: 4,
            children: [
              Text('Valor: \$$budget $currency/día', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: TrimixColors.inkSoft)),
              Text('Duración: $durDays días', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: TrimixColors.inkSoft)),
              Text('Impresiones: ${ins['impressions'] ?? 0}', style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted)),
              Text('Clics: ${ins['clicks'] ?? 0}', style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted)),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              OutlinedButton.icon(
                onPressed: _busy ? null : () => _editAd(ad),
                icon: const Icon(CupertinoIcons.pencil, size: 14),
                label: const Text('Editar', style: TextStyle(fontSize: 12)),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _busy ? null : () => _toggleAd(ad),
                  icon: Icon(isAct ? CupertinoIcons.pause_fill : CupertinoIcons.play_fill, size: 14),
                  label: Text(isAct ? 'Desactivar' : 'Activar', style: const TextStyle(fontSize: 12)),
                ),
              ),
              const SizedBox(width: 4),
              IconButton(
                tooltip: 'Eliminar anuncio',
                onPressed: _busy ? null : () => _deleteAd(ad),
                icon: const Icon(CupertinoIcons.trash, size: 18, color: TrimixColors.danger),
              ),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final bName = (b?['credentials']?['facebook']?['oauthPageName']?.toString().isNotEmpty == true)
        ? b!['credentials']['facebook']['oauthPageName'].toString()
        : (b?['name'] ?? 'Mi Página').toString();

    return RefreshIndicator(
      onRefresh: () => _loadForBrand(widget.activeBrand),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
        children: [
          TrimixSectionHeader(
            kicker: 'Meta Ads · $bName',
            title: 'Anuncios pagados',
            subtitle: 'Visualiza los anuncios activos e inactivos de esta página, actívalos, páusalos, elimínalos o crea nuevos fácilmente.',
            trailing: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                gradient: const LinearGradient(colors: [TrimixColors.pink, TrimixColors.violet]),
                borderRadius: BorderRadius.circular(999),
              ),
              child: const Text(
                'BETA',
                style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w700, letterSpacing: 0.8),
              ),
            ),
          ),

          Row(
            children: [
              if (!_adsConnected) ...[
                Expanded(
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: TrimixColors.ink),
                    onPressed: _busy ? null : _connectMetaAds,
                    icon: const Icon(CupertinoIcons.link, size: 15),
                    label: const Text('Conectar Meta Ads', style: TextStyle(fontSize: 12.5)),
                  ),
                ),
                const SizedBox(width: 8),
              ],
              OutlinedButton.icon(
                onPressed: _loading ? null : () => _loadForBrand(widget.activeBrand),
                icon: const Icon(Icons.refresh, size: 16),
                label: const Text('Actualizar', style: TextStyle(fontSize: 12.5)),
              ),
            ],
          ),

          if (_adAccounts.isNotEmpty) ...[
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _adAccounts.any((a) => a['id'].toString() == _selectedAccountId)
                  ? _selectedAccountId
                  : _adAccounts.first['id'].toString(),
              decoration: const InputDecoration(labelText: 'Cuenta publicitaria Meta'),
              items: _adAccounts
                  .map((a) => DropdownMenuItem<String>(
                        value: a['id'].toString(),
                        child: Text('${a['name']} (${a['currency']})'),
                      ))
                  .toList(),
              onChanged: (v) async {
                if (v == null) return;
                setState(() => _selectedAccountId = v);
                await widget.api.saveBrandAdsConfig(_loadedBrandId, v);
                await _loadForBrand(widget.activeBrand);
              },
            ),
          ],

          if (_requirements != null) ...[
            const SizedBox(height: 10),
            Builder(builder: (_) {
              final st = (_requirements!['overallStatus'] ?? 'partial').toString();
              final col = st == 'ready'
                  ? TrimixColors.ok
                  : (st == 'requirements_missing' ? TrimixColors.danger : TrimixColors.warn);
              final checks = ((_requirements!['checks'] as List<dynamic>?) ?? [])
                  .map((e) => Map<String, dynamic>.from(e as Map))
                  .toList();
              return Container(
                padding: const EdgeInsets.all(13),
                decoration: BoxDecoration(
                  color: col.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      (_requirements!['headline'] ?? '').toString(),
                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: col),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      (_requirements!['detail'] ?? '').toString(),
                      style: const TextStyle(fontSize: 12, color: TrimixColors.inkSoft, height: 1.4),
                    ),
                    const SizedBox(height: 8),
                    for (final ck in checks)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Text(
                          '${ck['ok'] == true ? '✓' : '·'} ${ck['label']}: ${ck['note']}',
                          style: const TextStyle(fontSize: 11.8, color: TrimixColors.inkSoft),
                        ),
                      ),
                  ],
                ),
              );
            }),
          ],

          if (_feedback.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(_feedback, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep)),
          ],

          const SizedBox(height: 14),

          // Crear nuevo anuncio (colapsable)
          Material(
            color: TrimixColors.surface,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: const BorderSide(color: TrimixColors.border),
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: [
                ListTile(
                  dense: true,
                  leading: const Icon(CupertinoIcons.add_circled_solid, color: TrimixColors.pink),
                  title: const Text('Crear nuevo anuncio', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                  trailing: Icon(_createExpanded ? CupertinoIcons.chevron_up : CupertinoIcons.chevron_down, size: 16),
                  onTap: () => setState(() => _createExpanded = !_createExpanded),
                ),
                if (_createExpanded)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Nombre del anuncio')),
                        const SizedBox(height: 8),
                        DropdownButtonFormField<String>(
                          initialValue: _objective,
                          decoration: const InputDecoration(labelText: 'Objetivo'),
                          items: const [
                            DropdownMenuItem(value: 'OUTCOME_TRAFFIC', child: Text('Tráfico web / WhatsApp')),
                            DropdownMenuItem(value: 'OUTCOME_ENGAGEMENT', child: Text('Mensajes e interacción')),
                            DropdownMenuItem(value: 'OUTCOME_AWARENESS', child: Text('Alcance y reconocimiento')),
                            DropdownMenuItem(value: 'OUTCOME_LEADS', child: Text('Clientes potenciales')),
                          ],
                          onChanged: (v) {
                            if (v != null) setState(() => _objective = v);
                          },
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _budgetCtrl,
                                keyboardType: TextInputType.number,
                                decoration: const InputDecoration(labelText: 'Valor diario CLP'),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: _durationCtrl,
                                keyboardType: TextInputType.number,
                                decoration: const InputDecoration(labelText: 'Duración (días)'),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        DropdownButtonFormField<String>(
                          initialValue: _initialStatus,
                          decoration: const InputDecoration(labelText: 'Estado inicial'),
                          items: const [
                            DropdownMenuItem(value: 'PAUSED', child: Text('Pausado')),
                            DropdownMenuItem(value: 'ACTIVE', child: Text('Activo')),
                          ],
                          onChanged: (v) {
                            if (v != null) setState(() => _initialStatus = v);
                          },
                        ),
                        const SizedBox(height: 8),
                        TextField(controller: _headlineCtrl, decoration: const InputDecoration(labelText: 'Titular')),
                        const SizedBox(height: 8),
                        TextField(controller: _textCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Texto principal')),
                        const SizedBox(height: 8),
                        TextField(controller: _urlCtrl, decoration: const InputDecoration(labelText: 'Enlace / WhatsApp')),
                        const SizedBox(height: 12),
                        TrimixGradientButton(
                          label: 'Subir / crear anuncio',
                          icon: CupertinoIcons.paperplane_fill,
                          loading: _busy,
                          onPressed: _createAd,
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),

          const SizedBox(height: 18),
          if (_loading)
            const Center(child: Padding(padding: EdgeInsets.all(20), child: CircularProgressIndicator()))
          else ...[
            Text('Anuncios activos (${_activeAds.length})', style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700, color: TrimixColors.ink)),
            const SizedBox(height: 8),
            if (_activeAds.isEmpty)
              const Padding(
                padding: EdgeInsets.only(bottom: 14),
                child: Text('No hay anuncios activos actualmente para esta página.', style: TextStyle(fontSize: 12.5, color: TrimixColors.muted)),
              )
            else
              ..._activeAds.map(_buildAdCard),

            const Divider(height: 24, color: TrimixColors.border),
            Text('Anuncios inactivos / pausados (${_inactiveAds.length})', style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700, color: TrimixColors.ink)),
            const SizedBox(height: 8),
            if (_inactiveAds.isEmpty)
              const Text('No hay anuncios pausados ni borradores en esta página.', style: TextStyle(fontSize: 12.5, color: TrimixColors.muted))
            else
              ..._inactiveAds.map(_buildAdCard),
          ],

          if (_adsConnected) ...[
            const Divider(height: 28, color: TrimixColors.border),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: TrimixColors.danger,
                side: BorderSide(color: TrimixColors.danger.withValues(alpha: 0.45)),
              ),
              onPressed: _busy ? null : _disconnectMetaAds,
              icon: const Icon(CupertinoIcons.xmark_circle, size: 16),
              label: const Text('Desconectar administrador de anuncios', style: TextStyle(fontSize: 12.5)),
            ),
          ],
        ],
      ),
    );
  }
}
