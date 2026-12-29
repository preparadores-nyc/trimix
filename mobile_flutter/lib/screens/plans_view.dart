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
      _msg = 'Conectando con Mercado Pago (10 días gratis · \$0 hoy)...';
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
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 36),
      children: [
        const TrimixSectionHeader(
          kicker: '10 días gratis · \$0 hoy',
          title: 'Planes Trimix',
          subtitle: 'Empieza con 10 días 100% gratis ingresando tu tarjeta o medio de pago primero. Sin cobros hoy; cancelas antes del día 10.',
        ),

        Container(
          padding: const EdgeInsets.all(14),
          margin: const EdgeInsets.only(bottom: 16),
          decoration: BoxDecoration(
            gradient: LinearGradient(
              colors: [
                TrimixColors.pink.withValues(alpha: 0.10),
                TrimixColors.violet.withValues(alpha: 0.10),
              ],
            ),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: TrimixColors.pink.withValues(alpha: 0.28)),
          ),
          child: const Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(CupertinoIcons.sparkles, color: TrimixColors.pinkDeep, size: 20),
              SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Prueba 10 días gratis (\$0 hoy)',
                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: TrimixColors.ink),
                    ),
                    SizedBox(height: 3),
                    Text(
                      'Ahorra más de 80% frente a contratar diseñador + editor + CM. Ingresa tu medio de pago para activar los 10 días gratis.',
                      style: TextStyle(fontSize: 12, color: TrimixColors.inkSoft, height: 1.38),
                    ),
                  ],
                ),
              ),
            ],
          ),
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

        ...widget.plans.where((p) => (p['id'] ?? '').toString() != 'trial').map((p) {
          final id = (p['id'] ?? '').toString();
          final isCur = id == curPlanId;
          final isPopular = id == 'pro';
          final features = (p['features'] as List<dynamic>?) ?? [];
          return Container(
            margin: const EdgeInsets.only(bottom: 14),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: TrimixColors.surface,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                color: isCur
                    ? TrimixColors.ok
                    : (isPopular ? TrimixColors.pink : TrimixColors.border),
                width: (isCur || isPopular) ? 2 : 1,
              ),
              boxShadow: isPopular
                  ? [
                      BoxShadow(
                        color: TrimixColors.pink.withValues(alpha: 0.10),
                        blurRadius: 16,
                        offset: const Offset(0, 6),
                      ),
                    ]
                  : null,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        (p['name'] ?? id).toString(),
                        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: TrimixColors.ink),
                      ),
                    ),
                    if (isCur)
                      const TrimixStatusChip(label: 'Tu plan', color: TrimixColors.ok)
                    else
                      TrimixStatusChip(
                        label: isPopular ? 'Popular · 10 días gratis' : '10 días gratis',
                        color: isPopular ? TrimixColors.pinkDeep : TrimixColors.violet,
                      ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  (p['billingLabel'] ?? '').toString(),
                  style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep),
                ),
                const SizedBox(height: 3),
                const Text(
                  '\$0 hoy ingresando tu tarjeta · Primer cobro al día 11 · Cancela cuando quieras',
                  style: TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                ),
                const SizedBox(height: 12),
                ...features.take(4).map((f) => Padding(
                      padding: const EdgeInsets.only(bottom: 5),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Padding(
                            padding: EdgeInsets.only(top: 2),
                            child: Icon(CupertinoIcons.checkmark_alt, size: 15, color: TrimixColors.pink),
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(f.toString(), style: const TextStyle(fontSize: 12.5, color: TrimixColors.inkSoft, height: 1.35)),
                          ),
                        ],
                      ),
                    )),
                if (!isIosNative) ...[
                  const SizedBox(height: 12),
                  TrimixGradientButton(
                    label: isCur ? 'Plan activo' : 'Probar 10 días gratis (\$0 hoy)',
                    loading: _busy,
                    onPressed: isCur ? null : () => _checkout(id),
                  ),
                ] else ...[
                  const SizedBox(height: 10),
                  const Text(
                    'Activa tus 10 días gratis o gestiona tu plan desde tu cuenta web de Trimix.',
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
