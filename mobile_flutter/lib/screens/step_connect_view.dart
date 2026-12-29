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

class _StepConnectViewState extends State<StepConnectView> {
  bool _busy = false;
  bool _dirty = false;
  String _feedback = '';
  List<String> _savedChannels = const ['instagram', 'facebook'];
  String _loadedBrandId = '';

  @override
  void initState() {
    super.initState();
    _syncSaved(widget.activeBrand);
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
      setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _selectMetaPage(String pageId) async {
    final b = widget.activeBrand;
    if (b == null) return;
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
      setState(() {
        _feedback = res['createdWorkspace'] == true
            ? 'Espacio independiente creado para esta página (sus ajustes quedan 100% separados).'
            : 'Página activa cambiada con su propia configuración separada.';
      });
    } catch (e) {
      setState(() => _feedback = e.toString());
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

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final creds = (b?['credentials'] as Map<String, dynamic>?) ?? {};
    final fb = (creds['facebook'] as Map<String, dynamic>?) ?? {};
    final ig = (creds['instagram'] as Map<String, dynamic>?) ?? {};
    final compat = (creds['compatibility'] as Map<String, dynamic>?) ?? {};
    final pages = (fb['oauthPages'] as List<dynamic>?) ?? [];
    final overallStatus = (compat['overallStatus'] ?? 'pending').toString();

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

        // Mis páginas (aisladas una por una)
        Row(
          children: [
            const Text(
              'Mis páginas',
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
        const SizedBox(height: 6),
        SizedBox(
          height: 54,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: widget.brands.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (_, idx) {
              final br = widget.brands[idx];
              final isSel = br['id'] == b?['id'];
              final logoUrl = widget.api.resolveUrl((br['logoUrl'] ?? '').toString());
              return ChoiceChip(
                selected: isSel,
                showCheckmark: false,
                avatar: CircleAvatar(
                  backgroundColor: Colors.white,
                  backgroundImage: NetworkImage(logoUrl),
                ),
                label: Text(
                  (br['name'] ?? 'Mi Página').toString(),
                  style: TextStyle(
                    fontWeight: isSel ? FontWeight.w600 : FontWeight.w600,
                    color: isSel ? TrimixColors.pinkDeep : TrimixColors.ink,
                  ),
                ),
                selectedColor: TrimixColors.pink.withValues(alpha: 0.14),
                backgroundColor: TrimixColors.surface,
                side: BorderSide(color: isSel ? TrimixColors.pink : TrimixColors.border),
                onSelected: (_) => widget.onSelectBrand(br['id'].toString()),
              );
            },
          ),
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
                onPressed: _busy ? null : widget.onRefresh,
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

        // Páginas detectadas por Meta OAuth (Sirve / No sirve + Portafolio)
        if (pages.isNotEmpty) ...[
          const SizedBox(height: 18),
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Páginas y portafolios Meta',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                ),
              ),
              if (pages.length > 1)
                TextButton.icon(
                  onPressed: _busy ? null : _syncAllPages,
                  icon: const Icon(CupertinoIcons.layers_alt, size: 15),
                  label: const Text('Separar todas', style: TextStyle(fontSize: 12.5)),
                ),
            ],
          ),
          const SizedBox(height: 8),
          ...pages.map((raw) {
            final pg = raw as Map<String, dynamic>;
            final pgId = (pg['id'] ?? '').toString();
            final isCur = pgId == (fb['oauthPageId'] ?? '').toString();
            final statusCode = (pg['statusCode'] ?? '').toString();
            final canUse = statusCode != 'no_permission';
            final portfolio = (pg['portfolioName'] ?? '').toString().trim();
            final igPart = pg['igUsername'] != null && pg['igUsername'].toString().isNotEmpty
                ? 'Instagram ${pg['igUsername']} · ${canUse ? "Compatible" : "Sin permisos"}'
                : (canUse ? 'Solo Facebook (sin IG vinculado)' : 'No sirve (sin permisos de publicación)');
            final subText = portfolio.isNotEmpty ? 'Portafolio: $portfolio · $igPart' : igPart;
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: ListTile(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: BorderSide(color: isCur ? TrimixColors.pink : TrimixColors.border),
                ),
                tileColor: TrimixColors.surface,
                title: Text(
                  (pg['name'] ?? 'Página').toString(),
                  style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 14),
                ),
                subtitle: Text(
                  subText,
                  style: const TextStyle(fontSize: 12),
                ),
                trailing: isCur
                    ? const TrimixStatusChip(label: 'Activa', color: TrimixColors.ok)
                    : TextButton(
                        onPressed: (!canUse || _busy) ? null : () => _selectMetaPage(pgId),
                        child: Text(canUse ? 'Trabajar aquí' : 'No sirve'),
                      ),
              ),
            );
          }),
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
