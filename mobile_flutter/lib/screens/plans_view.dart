import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart' show defaultTargetPlatform, kIsWeb;
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class PlansView extends StatefulWidget {
  final TrimixApiClient api;
  final List<Map<String, dynamic>> plans;
  final Map<String, dynamic>? currentPlan;
  final bool isGuest;
  final VoidCallback onRequireAuth;

  const PlansView({
    super.key,
    required this.api,
    required this.plans,
    required this.currentPlan,
    required this.isGuest,
    required this.onRequireAuth,
  });

  @override
  State<PlansView> createState() => _PlansViewState();
}

class _PlansViewState extends State<PlansView> {
  bool _busy = false;
  String _msg = '';

  Future<void> _checkout(String planId) async {
    if (widget.isGuest) {
      widget.onRequireAuth();
      return;
    }
    setState(() {
      _busy = true;
      _msg = 'Conectando con Mercado Pago...';
    });
    try {
      final res = await widget.api.startCheckout(planId, 'subscription');
      final url = (res['initPoint'] ?? res['checkoutUrl'] ?? '').toString();
      if (url.isNotEmpty) {
        await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      }
      setState(() => _msg = '');
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isIosNative = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
    final curPlanId = (widget.currentPlan?['id'] ?? 'trial').toString();

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        const TrimixSectionHeader(
          kicker: 'Suscripción',
          title: 'Planes Trimix',
          subtitle: 'Automatiza 3 Historias diarias + 1 Flyer Feed + 1 Video Reel para tus páginas de Meta.',
        ),
        if (widget.currentPlan?['isUnlimited'] == true)
          Container(
            padding: const EdgeInsets.all(14),
            margin: const EdgeInsets.only(bottom: 16),
            decoration: BoxDecoration(
              color: TrimixColors.ok.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Row(
              children: [
                Icon(CupertinoIcons.checkmark_seal_fill, color: TrimixColors.ok),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Cuenta administradora activa · Acceso ilimitado sin cobro.',
                    style: TextStyle(fontWeight: FontWeight.w500, color: TrimixColors.ok),
                  ),
                ),
              ],
            ),
          ),

        ...widget.plans.map((p) {
          final id = (p['id'] ?? '').toString();
          final isCur = id == curPlanId;
          final isPaid = id != 'trial';
          final features = (p['features'] as List<dynamic>?) ?? [];
          return Container(
            margin: const EdgeInsets.only(bottom: 14),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: TrimixColors.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: isCur ? TrimixColors.pink : TrimixColors.border,
                width: isCur ? 2 : 1,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      (p['name'] ?? id).toString(),
                      style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                    ),
                    const Spacer(),
                    if (isCur) const TrimixStatusChip(label: 'Tu plan', color: TrimixColors.ok),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  (p['billingLabel'] ?? '').toString(),
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep),
                ),
                const SizedBox(height: 10),
                ...features.take(4).map((f) => Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Row(
                        children: [
                          const Icon(CupertinoIcons.checkmark_alt, size: 15, color: TrimixColors.pink),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(f.toString(), style: const TextStyle(fontSize: 12.5, color: TrimixColors.inkSoft)),
                          ),
                        ],
                      ),
                    )),
                if (isPaid && !isIosNative) ...[
                  const SizedBox(height: 12),
                  TrimixGradientButton(
                    label: isCur ? 'Plan activo' : 'Activar con Mercado Pago',
                    loading: _busy,
                    onPressed: isCur ? null : () => _checkout(id),
                  ),
                ] else if (isPaid && isIosNative) ...[
                  const SizedBox(height: 10),
                  const Text(
                    'Gestiona tu suscripción desde tu cuenta web de Trimix.',
                    style: TextStyle(fontSize: 12, color: TrimixColors.muted),
                  ),
                ],
              ],
            ),
          );
        }),

        if (_msg.isNotEmpty)
          Text(_msg, style: const TextStyle(fontSize: 12.5, color: TrimixColors.pinkDeep, fontWeight: FontWeight.w600)),
      ],
    );
  }
}
