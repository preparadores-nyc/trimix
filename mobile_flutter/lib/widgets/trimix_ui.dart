import 'package:flutter/material.dart';

/// Paleta y tipografía inspirada en Gmail (limpia, legible, pesos contenidos y alto contraste).
class TrimixColors {
  static const Color bg = Color(0xFFF6F8FC);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color tint = Color(0xFFF1F3F4);
  static const Color pink = Color(0xFFEC4899);
  static const Color pinkDeep = Color(0xFFBE185D);
  static const Color violet = Color(0xFF8B5CF6);
  static const Color ink = Color(0xFF202124);
  static const Color inkSoft = Color(0xFF3C4043);
  static const Color muted = Color(0xFF5F6368);
  static const Color border = Color(0xFFDADCE0);
  static const Color ok = Color(0xFF188038);
  static const Color warn = Color(0xFFB06000);
  static const Color danger = Color(0xFFD93025);
}

class TrimixSectionHeader extends StatelessWidget {
  final String kicker;
  final String title;
  final String subtitle;

  const TrimixSectionHeader({
    super.key,
    required this.kicker,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            kicker.toUpperCase(),
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w500,
              letterSpacing: 0.7,
              color: TrimixColors.pinkDeep,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            title,
            style: const TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w500,
              letterSpacing: -0.2,
              color: TrimixColors.ink,
              height: 1.24,
            ),
          ),
          const SizedBox(height: 5),
          Text(
            subtitle,
            style: const TextStyle(
              fontSize: 13.5,
              fontWeight: FontWeight.w400,
              color: TrimixColors.muted,
              height: 1.42,
            ),
          ),
        ],
      ),
    );
  }
}

class TrimixStatusChip extends StatelessWidget {
  final String label;
  final Color color;

  const TrimixStatusChip({
    super.key,
    required this.label,
    this.color = TrimixColors.muted,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 11.5,
          fontWeight: FontWeight.w500,
          color: color,
        ),
      ),
    );
  }
}

class TrimixGradientButton extends StatelessWidget {
  final String label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final bool loading;
  final bool fullWidth;

  const TrimixGradientButton({
    super.key,
    required this.label,
    this.icon,
    required this.onPressed,
    this.loading = false,
    this.fullWidth = true,
  });

  @override
  Widget build(BuildContext context) {
    final disabled = onPressed == null || loading;
    return Opacity(
      opacity: disabled ? 0.55 : 1.0,
      child: Container(
        width: fullWidth ? double.infinity : null,
        height: 46,
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            colors: [TrimixColors.pink, TrimixColors.violet],
          ),
          borderRadius: BorderRadius.circular(24),
          boxShadow: [
            BoxShadow(
              color: TrimixColors.pink.withValues(alpha: 0.20),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            borderRadius: BorderRadius.circular(24),
            onTap: disabled ? null : onPressed,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Row(
                mainAxisSize: fullWidth ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (loading) ...[
                    const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.0,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(width: 10),
                  ] else if (icon != null) ...[
                    Icon(icon, size: 17, color: Colors.white),
                    const SizedBox(width: 8),
                  ],
                  Flexible(
                    child: Text(
                      label,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 14,
                        fontWeight: FontWeight.w500,
                        letterSpacing: 0.1,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class TrimixStepNavBar extends StatelessWidget {
  final VoidCallback? onBack;
  final String? nextLabel;
  final VoidCallback? onNext;

  const TrimixStepNavBar({
    super.key,
    this.onBack,
    this.nextLabel,
    this.onNext,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 22, bottom: 16),
      child: Row(
        children: [
          if (onBack != null)
            TextButton.icon(
              onPressed: onBack,
              icon: const Icon(Icons.arrow_back_ios_new, size: 13),
              label: const Text('Anterior', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500)),
            ),
          const Spacer(),
          if (onNext != null && nextLabel != null)
            TrimixGradientButton(
              label: nextLabel!,
              icon: Icons.arrow_forward_rounded,
              onPressed: onNext,
              fullWidth: false,
            ),
        ],
      ),
    );
  }
}

String formatProductWithPrice(Map<String, dynamic>? prod) {
  if (prod == null) return '';
  final name = (prod['name'] ?? '').toString().trim();
  final price = (prod['price'] ?? '').toString().trim();
  return price.isNotEmpty ? '$name · $price' : name;
}
