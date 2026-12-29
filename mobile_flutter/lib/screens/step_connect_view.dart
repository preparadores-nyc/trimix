import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class StepConnectView extends StatefulWidget {
  final TrimixApiClient api;
  final List<Map<String, dynamic>> brands;
  final Map<String, dynamic>? activeBrand;
  final List<String> selectedChannels;
  final ValueChanged<String> onSelectBrand;
  final ValueChanged<List<String>> onChannelsChanged;
  final Future<void> Function() onRefresh;
  final VoidCallback onNext;

  const StepConnectView({
    super.key,
    required this.api,
    required this.brands,
    required this.activeBrand,
    required this.selectedChannels,
    required this.onSelectBrand,
    required this.onChannelsChanged,
    required this.onRefresh,
    required this.onNext,
  });

  @override
  State<StepConnectView> createState() => _StepConnectViewState();
}

class _StepConnectViewState extends State<StepConnectView> with WidgetsBindingObserver {
  bool _busy = false;
  bool _dirty = false;
  bool _awaitingOAuthReturn = false;
  String _feedback = '';
  List<String> _savedChannels = const ['instagram', 'facebook'];
  String _loadedBrandId = '';
  String _lastCelebratedPageKey = '';
  bool _hadConnectedBeforeOAuth = false;
  String _prevPageIdBeforeOAuth = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _syncSaved(widget.activeBrand);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _awaitingOAuthReturn && mounted) {
      _awaitingOAuthReturn = false;
      _refreshStatusAndCelebrateIfConnected();
    }
  }

  @override
  void didUpdateWidget(covariant StepConnectView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.activeBrand?['id'] != _loadedBrandId) {
      _syncSaved(widget.activeBrand);
    }
  }

  void _syncSaved(Map<String, dynamic>? b) {
    _loadedBrandId = (b?['id'] ?? '').toString();
    final t = (b?['schedule']?['targets'] as List<dynamic>?)?.map((e) => e.toString()).toList();
    _savedChannels = (t != null && t.isNotEmpty) ? t : List<String>.from(widget.selectedChannels);
    _dirty = false;
  }

  Future<void> _triggerCelebration({
    required String pageName,
    String portfolioName = '',
    String igUsername = '',
  }) async {
    if (!mounted) return;
    final key = '${pageName.trim().toLowerCase()}|${portfolioName.trim().toLowerCase()}';
    if (key == _lastCelebratedPageKey && key.isNotEmpty) {
      // Permitir celebrar nuevamente al reconectar explícitamente en un ciclo nuevo
      return;
    }
    _lastCelebratedPageKey = key;
    await showTrimixPageConnectedCelebration(
      context,
      pageName: pageName,
      portfolioName: portfolioName,
      igUsername: igUsername,
    );
  }

  Future<void> _refreshStatusAndCelebrateIfConnected() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await widget.onRefresh();
      if (!mounted) return;
      final b = widget.activeBrand;
      final creds = (b?['credentials'] as Map<String, dynamic>?) ?? {};
      final fb = (creds['facebook'] as Map<String, dynamic>?) ?? {};
      final ig = (creds['instagram'] as Map<String, dynamic>?) ?? {};
      final isNowConnected = fb['oauthConnected'] == true || ig['oauthConnected'] == true;
      final newPageId = (fb['oauthPageId'] ?? b?['metaPageId'] ?? '').toString();
      if (isNowConnected && (!_hadConnectedBeforeOAuth || (newPageId.isNotEmpty && newPageId != _prevPageIdBeforeOAuth))) {
        _lastCelebratedPageKey = '';
        final pageName = (fb['oauthPageName'] ?? b?['name'] ?? 'Tu página').toString();
        final portfolio = (b?['metaPortfolioName'] ?? fb['oauthPortfolioName'] ?? '').toString();
        final igUser = (ig['oauthUsername'] ?? '').toString();
        await _triggerCelebration(
          pageName: pageName,
          portfolioName: portfolio,
          igUsername: igUser,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _applyChanges() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      final sc = Map<String, dynamic>.from((b['schedule'] as Map<String, dynamic>?) ?? {});
      sc['targets'] = widget.selectedChannels;
      await widget.api.saveBrand({'id': b['id'], 'schedule': sc});
      await widget.onRefresh();
      if (mounted) {
        setState(() {
          _savedChannels = List<String>.from(widget.selectedChannels);
          _dirty = false;
          _feedback = '✓ Cambios aplicados en Conectar.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _discardChanges() {
    widget.onChannelsChanged(List<String>.from(_savedChannels));
    setState(() {
      _dirty = false;
      _feedback = 'Cambios descartados.';
    });
  }

  Future<void> _resetTab() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.resetBrandTab(b['id'].toString(), 'connect');
      await widget.onRefresh();
      if (mounted) {
        widget.onChannelsChanged(['instagram', 'facebook']);
        setState(() {
          _savedChannels = ['instagram', 'facebook'];
          _dirty = false;
          _feedback = 'Pestaña Conectar reestablecida a valores de fábrica.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _connectMetaOAuth() async {
    final b = widget.activeBrand;
    if (b == null) return;
    final creds = (b['credentials'] as Map<String, dynamic>?) ?? {};
    final fb = (creds['facebook'] as Map<String, dynamic>?) ?? {};
    final ig = (creds['instagram'] as Map<String, dynamic>?) ?? {};
    _hadConnectedBeforeOAuth = fb['oauthConnected'] == true || ig['oauthConnected'] == true;
    _prevPageIdBeforeOAuth = (fb['oauthPageId'] ?? b['metaPageId'] ?? '').toString();
    _awaitingOAuthReturn = true;

    setState(() {
      _busy = true;
      _feedback = 'Abriendo autorización oficial de Meta...';
    });
    try {
      final url = await widget.api.getMetaOAuthStartUrl(
        b['id'].toString(),
        mobileChannel: !kIsWeb,
      );
      if (url.isEmpty) throw Exception('No se pudo generar el enlace OAuth.');
      await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      setState(() {
        _feedback = 'Autoriza tu página en Meta y vuelve aquí; luego toca "Actualizar estado".';
      });
    } catch (e) {
      _awaitingOAuthReturn = false;
      setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _selectMetaPage(Map<String, dynamic> pg) async {
    final b = widget.activeBrand;
    if (b == null) return;
    final pageId = (pg['id'] ?? '').toString();
    if (pageId.isEmpty) return;
    setState(() {
      _busy = true;
      _feedback = 'Abriendo espacio independiente de esta página...';
    });
    try {
      final res = await widget.api.selectMetaPage(b['id'].toString(), pageId);
      final switchedId = (res['switchedBrandId'] ?? res['brand']?['id'] ?? '').toString();
      if (switchedId.isNotEmpty && switchedId != b['id'].toString()) {
        widget.onSelectBrand(switchedId);
      } else {
        await widget.onRefresh();
      }
      final resBrand = res['brand'] as Map<String, dynamic>?;
      final connectedName = (resBrand?['credentials']?['facebook']?['oauthPageName'] ??
              resBrand?['name'] ??
              pg['name'] ??
              'Tu página')
          .toString();
      final connectedPortfolio = (resBrand?['metaPortfolioName'] ??
              resBrand?['credentials']?['facebook']?['oauthPortfolioName'] ??
              pg['portfolioName'] ??
              '')
          .toString();
      final connectedIg = (resBrand?['credentials']?['instagram']?['oauthUsername'] ??
              pg['igUsername'] ??
              '')
          .toString();
      if (mounted) {
        setState(() {
          _feedback = res['createdWorkspace'] == true
              ? 'Espacio independiente creado para "$connectedName" (sus ajustes quedan 100% separados).'
              : 'Página activa cambiada a "$connectedName" con su propia configuración separada.';
        });
        _lastCelebratedPageKey = '';
        await _triggerCelebration(
          pageName: connectedName,
          portfolioName: connectedPortfolio,
          igUsername: connectedIg,
        );
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _syncAllPages() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _busy = true;
      _feedback = 'Separando todas tus páginas y portafolios en espacios independientes...';
    });
    try {
      final res = await widget.api.syncAllMetaPages(b['id'].toString());
      await widget.onRefresh();
      final count = (res['synced'] as List?)?.length ?? 0;
      setState(() => _feedback = '$count páginas organizadas en espacios 100% independientes.');
    } catch (e) {
      setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _disconnectOAuth() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.disconnectMetaOAuth(b['id'].toString());
      await widget.onRefresh();
      setState(() => _feedback = 'Conexión Meta desvinculada.');
    } catch (e) {
      setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _createNewPageDialog() async {
    final ctrl = TextEditingController();
    final name = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Nueva página'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: const InputDecoration(
            hintText: 'Ej: Mi Tienda Chile',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancelar')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: const Text('Crear'),
          ),
        ],
      ),
    );
    if (name == null || name.isEmpty) return;
    setState(() => _busy = true);
    try {
      final res = await widget.api.saveBrand({'name': name});
      final newId = res['brand']?['id']?.toString();
      await widget.onRefresh();
      if (newId != null && newId.isNotEmpty) widget.onSelectBrand(newId);
    } catch (e) {
      setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _toggleChannel(String ch, bool val) {
    final next = {...widget.selectedChannels};
    if (val) {
      next.add(ch);
    } else if (next.length > 1) {
      next.remove(ch);
    }
    widget.onChannelsChanged(next.toList());
    setState(() => _dirty = true);
  }

  /// Agrupa elementos por Portafolio Comercial (organigrama corporativo sutil)
  List<_PortfolioGroup<T>> _groupByPortfolio<T>(
    List<T> items,
    String Function(T) getPortfolioName,
  ) {
    final map = <String, _PortfolioGroup<T>>{};
    for (final item in items) {
      final raw = getPortfolioName(item).trim();
      final isStandalone = raw.isEmpty;
      final key = isStandalone ? '__standalone__' : raw.toLowerCase();
      map.putIfAbsent(
        key,
        () => _PortfolioGroup<T>(
          name: isStandalone ? 'Páginas independientes' : raw,
          isStandalone: isStandalone,
          items: <T>[],
        ),
      );
      map[key]!.items.add(item);
    }
    final groups = map.values.toList();
    groups.sort((a, b) {
      if (a.isStandalone != b.isStandalone) return a.isStandalone ? 1 : -1;
      return a.name.toLowerCase().compareTo(b.name.toLowerCase());
    });
    return groups;
  }

  Widget _buildPortfolioOrgTree<T>({
    required List<_PortfolioGroup<T>> groups,
    required String standaloneKicker,
    required Widget Function(T item, bool isLast) leafBuilder,
    required bool Function(T item) isActiveItem,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (int g = 0; g < groups.length; g++) ...[
          if (g > 0) const SizedBox(height: 14),
          _buildSinglePortfolioBranch<T>(
            group: groups[g],
            standaloneKicker: standaloneKicker,
            leafBuilder: leafBuilder,
            isActiveItem: isActiveItem,
          ),
        ],
      ],
    );
  }

  Widget _buildSinglePortfolioBranch<T>({
    required _PortfolioGroup<T> group,
    required String standaloneKicker,
    required Widget Function(T item, bool isLast) leafBuilder,
    required bool Function(T item) isActiveItem,
  }) {
    final countText = group.items.length == 1 ? '1 página' : '${group.items.length} páginas';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Nodo raíz corporativo sutil del Portafolio Comercial
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
          decoration: BoxDecoration(
            gradient: group.isStandalone
                ? null
                : LinearGradient(
                    colors: [
                      TrimixColors.pink.withValues(alpha: 0.06),
                      TrimixColors.violet.withValues(alpha: 0.05),
                    ],
                  ),
            color: group.isStandalone ? TrimixColors.tint.withValues(alpha: 0.72) : null,
            borderRadius: BorderRadius.circular(11),
            border: Border.all(
              color: group.isStandalone
                  ? TrimixColors.border.withValues(alpha: 0.75)
                  : TrimixColors.pink.withValues(alpha: 0.16),
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 26,
                height: 26,
                decoration: BoxDecoration(
                  color: group.isStandalone
                      ? TrimixColors.muted.withValues(alpha: 0.10)
                      : TrimixColors.pink.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(7),
                ),
                child: Icon(
                  group.isStandalone
                      ? CupertinoIcons.globe
                      : CupertinoIcons.briefcase_fill,
                  size: 13.5,
                  color: group.isStandalone ? TrimixColors.muted : TrimixColors.pinkDeep,
                ),
              ),
              const SizedBox(width: 9),
              Flexible(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      group.isStandalone ? standaloneKicker : 'PORTAFOLIO COMERCIAL',
                      style: const TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.9,
                        color: TrimixColors.muted,
                      ),
                    ),
                    Text(
                      group.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: TrimixColors.ink,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 9),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2.5),
                decoration: BoxDecoration(
                  color: group.isStandalone
                      ? TrimixColors.muted.withValues(alpha: 0.10)
                      : TrimixColors.pink.withValues(alpha: 0.11),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  countText,
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w600,
                    color: group.isStandalone ? TrimixColors.muted : TrimixColors.pinkDeep,
                  ),
                ),
              ),
            ],
          ),
        ),
        // Tronco y ramas del organigrama hacia cada página hija
        Padding(
          padding: const EdgeInsets.only(left: 14, top: 6),
          child: Column(
            children: [
              for (int i = 0; i < group.items.length; i++)
                _buildOrgLeafRow(
                  isLast: i == group.items.length - 1,
                  isActive: isActiveItem(group.items[i]),
                  child: leafBuilder(group.items[i], i == group.items.length - 1),
                ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildOrgLeafRow({
    required bool isLast,
    required bool isActive,
    required Widget child,
  }) {
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 22,
            child: CustomPaint(
              painter: _OrgBranchLinePainter(
                isLast: isLast,
                isActive: isActive,
              ),
            ),
          ),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: isLast ? 0 : 8),
              child: child,
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final creds = (b?['credentials'] as Map<String, dynamic>?) ?? {};
    final fb = (creds['facebook'] as Map<String, dynamic>?) ?? {};
    final ig = (creds['instagram'] as Map<String, dynamic>?) ?? {};
    final compat = (creds['compatibility'] as Map<String, dynamic>?) ?? {};
    final rawPages = (fb['oauthPages'] as List<dynamic>?) ?? [];
    final overallStatus = (compat['overallStatus'] ?? 'pending').toString();

    // Deduplicación defensiva en UI de workspaces (brands) y páginas Meta detectadas
    final seenBrandKeys = <String>{};
    final uniqueBrands = <Map<String, dynamic>>[];
    for (final br in widget.brands) {
      final pid = (br['metaPageId'] ?? br['credentials']?['facebook']?['oauthPageId'] ?? '').toString().trim();
      final k = pid.isNotEmpty ? 'meta:$pid' : 'id:${br['id']}';
      if (seenBrandKeys.add(k)) {
        uniqueBrands.add(br);
      }
    }

    final seenMetaIds = <String>{};
    final uniqueMetaPages = <Map<String, dynamic>>[];
    for (final raw in rawPages) {
      if (raw is! Map) continue;
      final pg = Map<String, dynamic>.from(raw);
      final pid = (pg['id'] ?? '').toString().trim();
      if (pid.isEmpty || !seenMetaIds.add(pid)) continue;
      uniqueMetaPages.add(pg);
    }

    final brandGroups = _groupByPortfolio<Map<String, dynamic>>(
      uniqueBrands,
      (br) => (br['metaPortfolioName'] ?? br['credentials']?['facebook']?['oauthPortfolioName'] ?? '').toString(),
    );

    final metaPageGroups = _groupByPortfolio<Map<String, dynamic>>(
      uniqueMetaPages,
      (pg) => (pg['portfolioName'] ?? '').toString(),
    );

    final statusColor = overallStatus == 'ready'
        ? TrimixColors.ok
        : overallStatus == 'partial'
            ? TrimixColors.warn
            : overallStatus == 'incompatible'
                ? TrimixColors.danger
                : TrimixColors.muted;

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        TrimixSectionHeader(
          kicker: 'Paso 1 de 5',
          title: 'Conecta tus redes',
          subtitle: 'Vincula tu Página de Facebook e Instagram Profesional por autorización oficial Meta OAuth.',
          trailing: TrimixResetTabButton(
            tabLabel: 'Conectar',
            busy: _busy,
            onConfirmedReset: _resetTab,
          ),
        ),

        // Mis páginas organizadas en organigrama corporativo por Portafolio Comercial
        Row(
          children: [
            const Text(
              'Mis páginas por portafolio',
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.ink),
            ),
            const Spacer(),
            TextButton.icon(
              onPressed: _busy ? null : _createNewPageDialog,
              icon: const Icon(Icons.add, size: 17),
              label: const Text('Nueva página'),
            ),
          ],
        ),
        const SizedBox(height: 8),
        _buildPortfolioOrgTree<Map<String, dynamic>>(
          groups: brandGroups,
          standaloneKicker: 'ESPACIO INDEPENDIENTE',
          isActiveItem: (br) => br['id'] == b?['id'],
          leafBuilder: (br, _) {
            final isSel = br['id'] == b?['id'];
            final bCreds = (br['credentials'] as Map<String, dynamic>?) ?? {};
            final bFb = (bCreds['facebook'] as Map<String, dynamic>?) ?? {};
            final bIg = (bCreds['instagram'] as Map<String, dynamic>?) ?? {};
            final fbOn = bFb['oauthConnected'] == true;
            final igOn = bIg['oauthConnected'] == true;
            final logoUrl = widget.api.resolveUrl((br['logoUrl'] ?? '').toString());
            final displayName = (bFb['oauthPageName']?.toString().isNotEmpty == true)
                ? bFb['oauthPageName'].toString()
                : (br['name'] ?? 'Mi Página').toString();
            final igUser = (bIg['oauthUsername'] ?? '').toString();
            final statusTxt = (fbOn && igOn)
                ? 'FB + IG'
                : (fbOn ? 'Solo FB' : 'Pendiente');
            final statusCol = (fbOn && igOn)
                ? TrimixColors.ok
                : (fbOn ? TrimixColors.warn : TrimixColors.muted);

            return InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () => widget.onSelectBrand(br['id'].toString()),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
                decoration: BoxDecoration(
                  color: isSel
                      ? TrimixColors.pink.withValues(alpha: 0.08)
                      : TrimixColors.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: isSel
                        ? TrimixColors.pink.withValues(alpha: 0.55)
                        : TrimixColors.border.withValues(alpha: 0.8),
                  ),
                ),
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 17,
                      backgroundColor: Colors.white,
                      backgroundImage: NetworkImage(logoUrl),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            displayName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: isSel ? FontWeight.w700 : FontWeight.w600,
                              color: isSel ? TrimixColors.pinkDeep : TrimixColors.ink,
                            ),
                          ),
                          if (igUser.isNotEmpty)
                            Text(
                              igUser,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 6),
                    TrimixStatusChip(
                      label: isSel ? 'Activa · $statusTxt' : statusTxt,
                      color: isSel ? TrimixColors.pinkDeep : statusCol,
                    ),
                  ],
                ),
              ),
            );
          },
        ),

        const SizedBox(height: 20),
        const Divider(height: 1, color: TrimixColors.border),
        const SizedBox(height: 20),

        // Botón oficial Meta OAuth + actualizar estado
        TrimixGradientButton(
          label: fb['oauthConnected'] == true ? 'Reconectar con Meta OAuth' : 'Conectar Facebook e Instagram',
          icon: Icons.verified_user_rounded,
          loading: _busy,
          onPressed: _connectMetaOAuth,
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _busy ? null : _refreshStatusAndCelebrateIfConnected,
                icon: const Icon(Icons.refresh, size: 17),
                label: const Text('Actualizar estado'),
              ),
            ),
            if (fb['oauthConnected'] == true || ig['oauthConnected'] == true) ...[
              const SizedBox(width: 8),
              TextButton(
                onPressed: _busy ? null : _disconnectOAuth,
                style: TextButton.styleFrom(foregroundColor: TrimixColors.danger),
                child: const Text('Desvincular'),
              ),
            ],
          ],
        ),

        const SizedBox(height: 18),

        // Estado de compatibilidad Meta
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: statusColor.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    overallStatus == 'ready'
                        ? CupertinoIcons.checkmark_seal_fill
                        : CupertinoIcons.info_circle_fill,
                    size: 18,
                    color: statusColor,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      (compat['headline'] ?? 'Conecta tu cuenta Meta para validar tus páginas')
                          .toString()
                          .replaceAll(RegExp(r'^[^\wÁÉÍÓÚÑ¡¿]+'), ''),
                      style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5, color: statusColor),
                    ),
                  ),
                ],
              ),
              if ((compat['detail'] ?? '').toString().isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(
                  compat['detail'].toString(),
                  style: const TextStyle(fontSize: 12.5, color: TrimixColors.inkSoft, height: 1.4),
                ),
              ],
            ],
          ),
        ),

        // Páginas detectadas por Meta OAuth en organigrama corporativo por Portafolio Comercial
        if (uniqueMetaPages.isNotEmpty) ...[
          const SizedBox(height: 18),
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Páginas detectadas por portafolio',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                ),
              ),
              if (uniqueMetaPages.length > 1)
                TextButton.icon(
                  onPressed: _busy ? null : _syncAllPages,
                  icon: const Icon(CupertinoIcons.layers_alt, size: 15),
                  label: const Text('Separar todas', style: TextStyle(fontSize: 12.5)),
                ),
            ],
          ),
          const SizedBox(height: 8),
          _buildPortfolioOrgTree<Map<String, dynamic>>(
            groups: metaPageGroups,
            standaloneKicker: 'SIN PORTAFOLIO ASIGNADO',
            isActiveItem: (pg) => (pg['id'] ?? '').toString() == (fb['oauthPageId'] ?? '').toString(),
            leafBuilder: (pg, _) {
              final pgId = (pg['id'] ?? '').toString();
              final isCur = pgId == (fb['oauthPageId'] ?? '').toString();
              final statusCode = (pg['statusCode'] ?? '').toString();
              final canUse = statusCode != 'no_permission';
              final igPart = pg['igUsername'] != null && pg['igUsername'].toString().isNotEmpty
                  ? 'Instagram ${pg['igUsername']} · ${canUse ? "Compatible" : "Sin permisos"}'
                  : (canUse ? 'Solo Facebook (sin IG vinculado)' : 'No sirve (sin permisos de publicación)');

              return ListTile(
                dense: true,
                contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: BorderSide(color: isCur ? TrimixColors.pink : TrimixColors.border),
                ),
                tileColor: isCur ? TrimixColors.pink.withValues(alpha: 0.06) : TrimixColors.surface,
                title: Text(
                  (pg['name'] ?? 'Página').toString(),
                  style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5),
                ),
                subtitle: Text(
                  igPart,
                  style: const TextStyle(fontSize: 11.5),
                ),
                trailing: isCur
                    ? const TrimixStatusChip(label: 'Activa', color: TrimixColors.ok)
                    : TextButton(
                        onPressed: (!canUse || _busy) ? null : () => _selectMetaPage(pg),
                        child: Text(canUse ? 'Trabajar aquí' : 'No sirve'),
                      ),
              );
            },
          ),
        ],

        const SizedBox(height: 18),
        const Divider(height: 1, color: TrimixColors.border),
        const SizedBox(height: 14),

        // Canales a publicar (switches nativos adaptativos iOS/Android)
        const Text(
          'Canales activos para esta página',
          style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: TrimixColors.ink),
        ),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('Instagram', style: TextStyle(fontWeight: FontWeight.w500)),
          subtitle: Text(
            ig['oauthConnected'] == true
                ? 'Conectado: ${ig['oauthUsername'] ?? "Profesional"}'
                : '3 Historias 9:16 + 1 Video Reel',
            style: const TextStyle(fontSize: 12.5),
          ),
          value: widget.selectedChannels.contains('instagram'),
          onChanged: (v) => _toggleChannel('instagram', v),
        ),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('Facebook', style: TextStyle(fontWeight: FontWeight.w500)),
          subtitle: Text(
            fb['oauthConnected'] == true
                ? 'Conectado: ${fb['oauthPageName'] ?? "Página"}'
                : '3 Historias + 1 Publicación / Reel',
            style: const TextStyle(fontSize: 12.5),
          ),
          value: widget.selectedChannels.contains('facebook'),
          onChanged: (v) => _toggleChannel('facebook', v),
        ),

        if (_feedback.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(_feedback, style: const TextStyle(fontSize: 12.5, color: TrimixColors.pinkDeep, fontWeight: FontWeight.w600)),
        ],

        TrimixTabChangesBar(
          visible: _dirty,
          busy: _busy,
          label: 'Cambios sin aplicar en Conectar',
          onDiscard: _discardChanges,
          onApply: _applyChanges,
        ),

        TrimixStepNavBar(
          nextLabel: 'Siguiente: Negocio',
          onNext: widget.onNext,
        ),
      ],
    );
  }
}

class _PortfolioGroup<T> {
  final String name;
  final bool isStandalone;
  final List<T> items;

  _PortfolioGroup({
    required this.name,
    required this.isStandalone,
    required this.items,
  });
}

class _OrgBranchLinePainter extends CustomPainter {
  final bool isLast;
  final bool isActive;

  const _OrgBranchLinePainter({
    required this.isLast,
    required this.isActive,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final midY = (size.height - (isLast ? 0 : 8)) / 2;
    final linePaint = Paint()
      ..color = TrimixColors.pink.withValues(alpha: 0.28)
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;

    // Línea vertical del tronco
    canvas.drawLine(
      const Offset(4, 0),
      Offset(4, isLast ? midY : size.height),
      linePaint,
    );

    // Rama horizontal curva hacia la tarjeta de la página
    final path = Path()
      ..moveTo(4, midY - 6 > 0 ? midY - 6 : 0)
      ..quadraticBezierTo(4, midY, 10, midY)
      ..lineTo(size.width - 4, midY);
    canvas.drawPath(path, linePaint);

    // Micro-nodo circular al final de la rama
    final dotCenter = Offset(size.width - 3, midY);
    if (isActive) {
      canvas.drawCircle(
        dotCenter,
        4.6,
        Paint()..color = TrimixColors.pink.withValues(alpha: 0.18),
      );
      canvas.drawCircle(
        dotCenter,
        2.8,
        Paint()..color = TrimixColors.pink,
      );
    } else {
      canvas.drawCircle(dotCenter, 2.8, Paint()..color = Colors.white);
      canvas.drawCircle(
        dotCenter,
        2.8,
        Paint()
          ..color = TrimixColors.pink.withValues(alpha: 0.5)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.4,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _OrgBranchLinePainter oldDelegate) =>
      oldDelegate.isLast != isLast || oldDelegate.isActive != isActive;
}
