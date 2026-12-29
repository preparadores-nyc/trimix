import 'dart:math' as math;
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import '../services/trimix_api.dart';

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

/// Emblema oficial Trimix en contenedor squircle armónico (Android Material 3 & iOS Cupertino).
class TrimixBrandEmblem extends StatelessWidget {
  final double size;
  final double? radius;

  const TrimixBrandEmblem({
    super.key,
    this.size = 34,
    this.radius,
  });

  @override
  Widget build(BuildContext context) {
    final r = radius ?? (size * 0.28);
    final pad = (size * 0.15).clamp(4.0, 12.0);
    return Container(
      width: size,
      height: size,
      padding: EdgeInsets.all(pad),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFFFFFFF), Color(0xFFFDF2F8)],
        ),
        borderRadius: BorderRadius.circular(r),
        border: Border.all(
          color: TrimixColors.pink.withValues(alpha: 0.20),
          width: 1,
        ),
        boxShadow: [
          BoxShadow(
            color: TrimixColors.pink.withValues(alpha: 0.13),
            blurRadius: size * 0.28,
            offset: Offset(0, size * 0.08),
          ),
        ],
      ),
      child: Image.asset(
        'assets/logo_trimix.png',
        fit: BoxFit.contain,
      ),
    );
  }
}

/// Lockup completo de marca Trimix (emblema + tipografía) para Drawer, Auth y cabeceras.
class TrimixBrandLockup extends StatelessWidget {
  final double emblemSize;
  final String? subtitle;

  const TrimixBrandLockup({
    super.key,
    this.emblemSize = 42,
    this.subtitle = 'Estudio Creativo IA',
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        TrimixBrandEmblem(size: emblemSize),
        const SizedBox(width: 12),
        Flexible(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Trimix',
                style: TextStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.4,
                  color: Color(0xFF18181B),
                  height: 1.1,
                ),
              ),
              if (subtitle != null && subtitle!.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  subtitle!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w500,
                    color: TrimixColors.muted,
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class TrimixSectionHeader extends StatelessWidget {
  final String kicker;
  final String title;
  final String subtitle;
  final Widget? trailing;

  const TrimixSectionHeader({
    super.key,
    required this.kicker,
    required this.title,
    required this.subtitle,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  kicker.toUpperCase(),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w500,
                    letterSpacing: 0.7,
                    color: TrimixColors.pinkDeep,
                  ),
                ),
              ),
              if (trailing != null) trailing!,
            ],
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

/// Botón discreto "Reestablecer" para restaurar los valores de fábrica de una pestaña (post-análisis PDF/página).
class TrimixResetTabButton extends StatelessWidget {
  final String tabLabel;
  final bool busy;
  final Future<void> Function() onConfirmedReset;

  const TrimixResetTabButton({
    super.key,
    required this.tabLabel,
    this.busy = false,
    required this.onConfirmedReset,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: busy
          ? null
          : () async {
              final ok = await showDialog<bool>(
                context: context,
                builder: (ctx) => AlertDialog(
                  title: Text('Reestablecer $tabLabel'),
                  content: Text(
                    'Volverá la pestaña "$tabLabel" a los valores de fábrica creados tras analizar tu página o PDF.',
                  ),
                  actions: [
                    TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: TrimixColors.pink),
                      onPressed: () => Navigator.pop(ctx, true),
                      child: const Text('Reestablecer'),
                    ),
                  ],
                ),
              );
              if (ok == true) {
                await onConfirmedReset();
              }
            },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
        decoration: BoxDecoration(
          color: TrimixColors.surface,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: TrimixColors.border),
        ),
        child: const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(CupertinoIcons.arrow_counterclockwise, size: 11.5, color: TrimixColors.muted),
            SizedBox(width: 4),
            Text(
              'Reestablecer',
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: TrimixColors.muted),
            ),
          ],
        ),
      ),
    );
  }
}

/// Barra visible cuando hay cambios pendientes en una pestaña: botones "Descartar" y "Aplicar".
class TrimixTabChangesBar extends StatelessWidget {
  final bool visible;
  final bool busy;
  final String label;
  final VoidCallback onDiscard;
  final VoidCallback onApply;

  const TrimixTabChangesBar({
    super.key,
    required this.visible,
    this.busy = false,
    this.label = 'Cambios sin aplicar',
    required this.onDiscard,
    required this.onApply,
  });

  @override
  Widget build(BuildContext context) {
    if (!visible) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(top: 14, bottom: 6),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: TrimixColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: TrimixColors.pink.withValues(alpha: 0.4)),
        boxShadow: [
          BoxShadow(
            color: TrimixColors.pink.withValues(alpha: 0.10),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: TrimixColors.ink),
            ),
          ),
          OutlinedButton(
            style: OutlinedButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              minimumSize: const Size(0, 34),
            ),
            onPressed: busy ? null : onDiscard,
            child: const Text('Descartar', style: TextStyle(fontSize: 12.5)),
          ),
          const SizedBox(width: 8),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: TrimixColors.pink,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              minimumSize: const Size(0, 34),
            ),
            onPressed: busy ? null : onApply,
            child: busy
                ? const SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                : const Text('Aplicar', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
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

/// Tarjeta colapsable limpia y animada (minimizada por defecto para opciones no obligatorias).
class TrimixCollapsibleCard extends StatefulWidget {
  final String title;
  final String? badge;
  final Color badgeColor;
  final IconData? icon;
  final bool initiallyExpanded;
  final Widget child;

  const TrimixCollapsibleCard({
    super.key,
    required this.title,
    this.badge,
    this.badgeColor = TrimixColors.muted,
    this.icon,
    this.initiallyExpanded = false,
    required this.child,
  });

  @override
  State<TrimixCollapsibleCard> createState() => _TrimixCollapsibleCardState();
}

class _TrimixCollapsibleCardState extends State<TrimixCollapsibleCard> {
  late bool _expanded;

  @override
  void initState() {
    super.initState();
    _expanded = widget.initiallyExpanded;
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      curve: Curves.easeOutCubic,
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: TrimixColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: _expanded ? TrimixColors.pink.withValues(alpha: 0.36) : TrimixColors.border,
          width: _expanded ? 1.2 : 1.0,
        ),
        boxShadow: [
          BoxShadow(
            color: _expanded
                ? TrimixColors.pink.withValues(alpha: 0.08)
                : Colors.black.withValues(alpha: 0.025),
            blurRadius: _expanded ? 14 : 6,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            onTap: () => setState(() => _expanded = !_expanded),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
              child: Row(
                children: [
                  if (widget.icon != null) ...[
                    Container(
                      width: 30,
                      height: 30,
                      decoration: BoxDecoration(
                        color: _expanded
                            ? TrimixColors.pink.withValues(alpha: 0.12)
                            : TrimixColors.tint,
                        borderRadius: BorderRadius.circular(9),
                      ),
                      child: Icon(
                        widget.icon,
                        size: 16,
                        color: _expanded ? TrimixColors.pinkDeep : TrimixColors.inkSoft,
                      ),
                    ),
                    const SizedBox(width: 10),
                  ],
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.title,
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w600,
                            color: TrimixColors.ink,
                          ),
                        ),
                        if (widget.badge != null && widget.badge!.isNotEmpty) ...[
                          const SizedBox(height: 3),
                          Text(
                            widget.badge!,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w500,
                              color: widget.badgeColor,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                  AnimatedRotation(
                    turns: _expanded ? 0.5 : 0.0,
                    duration: const Duration(milliseconds: 220),
                    child: Icon(
                      Icons.keyboard_arrow_down_rounded,
                      size: 22,
                      color: _expanded ? TrimixColors.pinkDeep : TrimixColors.muted,
                    ),
                  ),
                ],
              ),
            ),
          ),
          AnimatedCrossFade(
            firstChild: const SizedBox.shrink(),
            secondChild: Container(
              width: double.infinity,
              padding: const EdgeInsets.fromLTRB(14, 2, 14, 14),
              decoration: const BoxDecoration(
                border: Border(top: BorderSide(color: Color(0xFFF1F3F4))),
              ),
              child: widget.child,
            ),
            crossFadeState: _expanded ? CrossFadeState.showSecond : CrossFadeState.showFirst,
            duration: const Duration(milliseconds: 220),
            sizeCurve: Curves.easeOutCubic,
          ),
        ],
      ),
    );
  }
}

/// Indicador animado elegante para cargas (estudios, vistas previas y generación).
class TrimixPulseLoader extends StatefulWidget {
  final String label;
  final double size;

  const TrimixPulseLoader({
    super.key,
    this.label = 'Cargando...',
    this.size = 44,
  });

  @override
  State<TrimixPulseLoader> createState() => _TrimixPulseLoaderState();
}

class _TrimixPulseLoaderState extends State<TrimixPulseLoader>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..repeat();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        AnimatedBuilder(
          animation: _ctrl,
          builder: (_, __) {
            final pulse = 0.88 + 0.14 * (1 - (2 * (_ctrl.value - 0.5)).abs());
            return Stack(
              alignment: Alignment.center,
              children: [
                Transform.scale(
                  scale: pulse * 1.35,
                  child: Container(
                    width: widget.size,
                    height: widget.size,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: RadialGradient(
                        colors: [
                          TrimixColors.pink.withValues(alpha: 0.28),
                          TrimixColors.violet.withValues(alpha: 0.0),
                        ],
                      ),
                    ),
                  ),
                ),
                RotationTransition(
                  turns: _ctrl,
                  child: Container(
                    width: widget.size,
                    height: widget.size,
                    padding: const EdgeInsets.all(3),
                    decoration: const BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: SweepGradient(
                        colors: [
                          TrimixColors.pink,
                          TrimixColors.violet,
                          Color(0xFF06B6D4),
                          TrimixColors.pink,
                        ],
                      ),
                    ),
                    child: Container(
                      decoration: const BoxDecoration(
                        shape: BoxShape.circle,
                        color: TrimixColors.surface,
                      ),
                    ),
                  ),
                ),
                TrimixBrandEmblem(size: widget.size * 0.62),
              ],
            );
          },
        ),
        if (widget.label.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text(
            widget.label,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w500,
              color: TrimixColors.muted,
            ),
          ),
        ],
      ],
    );
  }
}

/// Animación atrevida de apertura para iPhone y Android al iniciar Trimix.
class TrimixLaunchSplash extends StatefulWidget {
  final VoidCallback onFinished;

  const TrimixLaunchSplash({super.key, required this.onFinished});

  @override
  State<TrimixLaunchSplash> createState() => _TrimixLaunchSplashState();
}

class _TrimixLaunchSplashState extends State<TrimixLaunchSplash>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1450),
    );
    _ctrl.addStatusListener((st) {
      if (st == AnimationStatus.completed) {
        widget.onFinished();
      }
    });
    _ctrl.forward();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ctrl,
      builder: (_, __) {
        final t = _ctrl.value;
        final fadeOut = t > 0.78 ? (1.0 - ((t - 0.78) / 0.22)).clamp(0.0, 1.0) : 1.0;
        final pop = Curves.easeOutBack.transform((t / 0.45).clamp(0.0, 1.0));
        final textFade = Curves.easeOut.transform(((t - 0.18) / 0.30).clamp(0.0, 1.0));
        final ringScale = 0.5 + Curves.easeOutCubic.transform((t / 0.75).clamp(0.0, 1.0)) * 1.95;
        final ringAlpha = (1.0 - (t / 0.78)).clamp(0.0, 0.75);
        final barFill = Curves.easeInOutCubic.transform((t / 0.74).clamp(0.0, 1.0));

        return IgnorePointer(
          ignoring: t > 0.85,
          child: Opacity(
            opacity: fadeOut,
            child: Transform.scale(
              scale: t > 0.78 ? (1.0 + (t - 0.78) * 0.22) : 1.0,
              child: Container(
                width: double.infinity,
                height: double.infinity,
                decoration: const BoxDecoration(
                  gradient: RadialGradient(
                    center: Alignment(-0.25, -0.35),
                    radius: 1.25,
                    colors: [
                      Color(0xFF310A38),
                      Color(0xFF0E0B1C),
                      Color(0xFF06060C),
                    ],
                  ),
                ),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    // Halo expansivo de energía
                    Transform.scale(
                      scale: ringScale,
                      child: Container(
                        width: 190,
                        height: 190,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: TrimixColors.pink.withValues(alpha: ringAlpha),
                            width: 2.2,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: TrimixColors.violet.withValues(alpha: ringAlpha * 0.55),
                              blurRadius: 48,
                              spreadRadius: 8,
                            ),
                          ],
                        ),
                      ),
                    ),
                    // Aura prismática rotatoria
                    Transform.rotate(
                      angle: t * 4.5,
                      child: Container(
                        width: 220,
                        height: 220,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: SweepGradient(
                            colors: [
                              TrimixColors.pink.withValues(alpha: 0.24),
                              TrimixColors.violet.withValues(alpha: 0.22),
                              const Color(0xFF06B6D4).withValues(alpha: 0.18),
                              TrimixColors.pink.withValues(alpha: 0.24),
                            ],
                          ),
                        ),
                      ),
                    ),
                    Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Transform.scale(
                          scale: 0.55 + 0.45 * pop,
                          child: Container(
                            width: 96,
                            height: 96,
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                                colors: [Color(0xFFFFFFFF), Color(0xFFFDF2F8)],
                              ),
                              borderRadius: BorderRadius.circular(28),
                              boxShadow: [
                                BoxShadow(
                                  color: TrimixColors.pink.withValues(alpha: 0.48),
                                  blurRadius: 34,
                                  offset: const Offset(0, 12),
                                ),
                              ],
                            ),
                            child: Image.asset('assets/logo_trimix.png', fit: BoxFit.contain),
                          ),
                        ),
                        const SizedBox(height: 20),
                        Opacity(
                          opacity: textFade,
                          child: Transform.translate(
                            offset: Offset(0, (1 - textFade) * 14),
                            child: const Column(
                              children: [
                                Text(
                                  'TRIMIX',
                                  style: TextStyle(
                                    fontSize: 30,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 7.5,
                                    color: Colors.white,
                                    decoration: TextDecoration.none,
                                  ),
                                ),
                                SizedBox(height: 6),
                                Text(
                                  'ESTUDIO CREATIVO AUTOMÁTICO',
                                  style: TextStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w600,
                                    letterSpacing: 2.6,
                                    color: Color(0xFFF472B6),
                                    decoration: TextDecoration.none,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 22),
                        Container(
                          width: 144,
                          height: 4,
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          alignment: Alignment.centerLeft,
                          child: FractionallySizedBox(
                            widthFactor: barFill,
                            child: Container(
                              decoration: BoxDecoration(
                                gradient: const LinearGradient(
                                  colors: [TrimixColors.pink, TrimixColors.violet, Color(0xFF06B6D4)],
                                ),
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

/// Tarjeta reutilizable de Plantillas Guardables por Sección o Plantilla Completa de Página (a nivel cuenta).
class TrimixPresetTemplateCard extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? activeBrand;
  final String section; // topics | flyer_design | reel_design | schedule | full_page
  final String title;
  final String subtitle;
  final bool prominent;
  final Future<void> Function()? onBeforeSave;
  final Future<void> Function() onApplied;
  final Map<String, dynamic>? Function()? copyProvider;
  final Future<void> Function(Map<String, dynamic>? appliedCopy)? onAppliedWithCopy;

  const TrimixPresetTemplateCard({
    super.key,
    required this.api,
    required this.activeBrand,
    required this.section,
    required this.title,
    required this.subtitle,
    this.prominent = false,
    this.onBeforeSave,
    required this.onApplied,
    this.copyProvider,
    this.onAppliedWithCopy,
  });

  @override
  State<TrimixPresetTemplateCard> createState() => _TrimixPresetTemplateCardState();
}

class _TrimixPresetTemplateCardState extends State<TrimixPresetTemplateCard> {
  List<Map<String, dynamic>> _presets = [];
  String _selectedId = '';
  bool _busy = false;
  String _status = '';
  String _lastBrandId = '';

  @override
  void initState() {
    super.initState();
    _lastBrandId = (widget.activeBrand?['id'] ?? '').toString();
    _loadPresets();
  }

  @override
  void didUpdateWidget(covariant TrimixPresetTemplateCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    final nextId = (widget.activeBrand?['id'] ?? '').toString();
    if (nextId != _lastBrandId) {
      _lastBrandId = nextId;
      _loadPresets();
    }
  }

  Future<void> _loadPresets() async {
    final bid = (widget.activeBrand?['id'] ?? '').toString();
    if (bid.isEmpty || bid == 'demo-page') return;
    try {
      final res = await widget.api.listPresetTemplates(section: widget.section);
      final list = ((res['presets'] as List<dynamic>?) ?? [])
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
      if (!mounted) return;
      setState(() {
        _presets = list;
        if (!_presets.any((p) => p['id'].toString() == _selectedId)) {
          _selectedId = '';
        }
      });
    } catch (_) {}
  }

  Future<void> _saveCurrent() async {
    final b = widget.activeBrand;
    if (b == null) return;
    final ctrl = TextEditingController(
      text: '${(b['name'] ?? 'Mi Página').toString()} · ${widget.section == 'full_page' ? 'Completa' : widget.title.split(' ').last}',
    );
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(widget.section == 'full_page' ? 'Guardar plantilla completa' : 'Guardar plantilla de sección'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Quedará visible e invocable desde cualquier página de tu cuenta.',
              style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: ctrl,
              autofocus: true,
              decoration: const InputDecoration(labelText: 'Nombre de la plantilla'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Guardar')),
        ],
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return;

    setState(() {
      _busy = true;
      _status = 'Guardando plantilla en tu cuenta...';
    });
    try {
      if (widget.onBeforeSave != null) {
        await widget.onBeforeSave!();
      }
      final res = await widget.api.savePresetTemplate(
        section: widget.section,
        name: ctrl.text.trim(),
        brandId: b['id'].toString(),
        sourceBrandName: (b['name'] ?? '').toString(),
        copy: widget.copyProvider?.call(),
      );
      await _loadPresets();
      final savedId = (res['preset']?['id'] ?? '').toString();
      if (mounted) {
        setState(() {
          if (savedId.isNotEmpty) _selectedId = savedId;
          _status = 'Plantilla "${ctrl.text.trim()}" guardada a nivel cuenta (visible desde cualquier página).';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _status = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _applySelected() async {
    final b = widget.activeBrand;
    if (b == null || _selectedId.isEmpty) return;
    setState(() {
      _busy = true;
      _status = 'Aplicando plantilla a esta página...';
    });
    try {
      final res = await widget.api.applyPresetTemplate(_selectedId, b['id'].toString());
      final appliedCopy = res['copy'] is Map ? Map<String, dynamic>.from(res['copy'] as Map) : null;
      if (widget.onAppliedWithCopy != null) {
        await widget.onAppliedWithCopy!(appliedCopy);
      } else {
        await widget.onApplied();
      }
      if (mounted) {
        setState(() => _status = 'Plantilla "${res['presetName'] ?? ''}" aplicada a esta página.');
      }
    } catch (e) {
      if (mounted) setState(() => _status = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _overwriteSelected() async {
    final b = widget.activeBrand;
    if (b == null || _selectedId.isEmpty) return;
    final found = _presets.where((p) => p['id'].toString() == _selectedId).toList();
    if (found.isEmpty) return;
    final existingName = (found.first['name'] ?? 'Plantilla').toString();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Sobreescribir plantilla'),
        content: Text('¿Sobreescribir "$existingName" con la configuración actual de esta página?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Sobreescribir')),
        ],
      ),
    );
    if (ok != true) return;
    setState(() {
      _busy = true;
      _status = 'Sobreescribiendo "$existingName"...';
    });
    try {
      if (widget.onBeforeSave != null) {
        await widget.onBeforeSave!();
      }
      await widget.api.savePresetTemplate(
        section: widget.section,
        name: existingName,
        overwriteId: _selectedId,
        brandId: b['id'].toString(),
        sourceBrandName: (b['name'] ?? '').toString(),
        copy: widget.copyProvider?.call(),
      );
      await _loadPresets();
      if (mounted) setState(() => _status = '✓ Plantilla "$existingName" sobreescrita.');
    } catch (e) {
      if (mounted) setState(() => _status = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _deleteSelected() async {
    if (_selectedId.isEmpty) return;
    setState(() => _busy = true);
    try {
      await widget.api.deletePresetTemplate(_selectedId);
      await _loadPresets();
      if (mounted) setState(() => _status = 'Plantilla eliminada de tu cuenta.');
    } catch (e) {
      if (mounted) setState(() => _status = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _buildBody() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 8),
        Text(
          widget.subtitle,
          style: const TextStyle(fontSize: 12, color: TrimixColors.muted, height: 1.38),
        ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          initialValue: _selectedId,
          isExpanded: true,
          decoration: const InputDecoration(
            isDense: true,
            contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 10),
          ),
          items: [
            DropdownMenuItem(
              value: '',
              child: Text(
                _presets.isEmpty ? 'Aún no hay plantillas guardadas aquí' : 'Elegir plantilla de tu cuenta (${_presets.length})...',
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 13),
              ),
            ),
            for (final p in _presets)
              DropdownMenuItem(
                value: p['id'].toString(),
                child: Text(
                  '${p['name']}${(p['sourceBrandName'] ?? '').toString().isNotEmpty ? ' · (${p['sourceBrandName']})' : ''}',
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13),
                ),
              ),
          ],
          onChanged: _busy ? null : (v) => setState(() => _selectedId = v ?? ''),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilledButton.tonal(
              onPressed: (_busy || _selectedId.isEmpty) ? null : _applySelected,
              child: const Text('Aplicar', style: TextStyle(fontSize: 12.5)),
            ),
            if (_selectedId.isNotEmpty)
              OutlinedButton(
                onPressed: _busy ? null : _overwriteSelected,
                child: const Text('Sobreescribir', style: TextStyle(fontSize: 12.5)),
              ),
            FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: widget.prominent ? TrimixColors.pink : TrimixColors.ink,
              ),
              onPressed: _busy ? null : _saveCurrent,
              child: Text(
                widget.section == 'full_page' ? 'Guardar plantilla completa' : 'Guardar plantilla',
                style: const TextStyle(fontSize: 12.5),
              ),
            ),
            if (_selectedId.isNotEmpty)
              TextButton(
                onPressed: _busy ? null : _deleteSelected,
                child: const Text('Eliminar', style: TextStyle(fontSize: 12, color: TrimixColors.danger)),
              ),
          ],
        ),
        if (_status.isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(
            _status,
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: TrimixColors.pinkDeep),
          ),
        ],
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final badgeText = _presets.isEmpty
        ? 'Nivel cuenta · Opcional'
        : '${_presets.length} guardada${_presets.length == 1 ? '' : 's'} · Nivel cuenta';

    if (widget.prominent) {
      return Container(
        margin: const EdgeInsets.only(top: 10, bottom: 10),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          gradient: LinearGradient(
            colors: [
              TrimixColors.pink.withValues(alpha: 0.08),
              TrimixColors.violet.withValues(alpha: 0.08),
            ],
          ),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: TrimixColors.pink.withValues(alpha: 0.30)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(CupertinoIcons.layers_alt_fill, size: 18, color: TrimixColors.pinkDeep),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    widget.title,
                    style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700, color: TrimixColors.ink),
                  ),
                ),
                TrimixStatusChip(label: _presets.isEmpty ? 'Cuenta' : '${_presets.length}', color: TrimixColors.pinkDeep),
              ],
            ),
            _buildBody(),
          ],
        ),
      );
    }

    return TrimixCollapsibleCard(
      title: widget.title,
      badge: badgeText,
      badgeColor: _presets.isNotEmpty ? TrimixColors.ok : TrimixColors.muted,
      icon: CupertinoIcons.bookmark_fill,
      child: _buildBody(),
    );
  }
}

/// Biblioteca nativa de Imágenes por Carpetas (a nivel cuenta) para reutilizar fotos en cualquier producto o página.
Future<String?> showTrimixMediaLibrarySheet(
  BuildContext context, {
  required TrimixApiClient api,
  String title = 'Biblioteca de imágenes',
  bool selectMode = true,
}) {
  return showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    backgroundColor: TrimixColors.surface,
    builder: (ctx) => _TrimixMediaLibrarySheetBody(
      api: api,
      title: title,
      selectMode: selectMode,
    ),
  );
}

class _TrimixMediaLibrarySheetBody extends StatefulWidget {
  final TrimixApiClient api;
  final String title;
  final bool selectMode;

  const _TrimixMediaLibrarySheetBody({
    required this.api,
    required this.title,
    required this.selectMode,
  });

  @override
  State<_TrimixMediaLibrarySheetBody> createState() => _TrimixMediaLibrarySheetBodyState();
}

class _TrimixMediaLibrarySheetBodyState extends State<_TrimixMediaLibrarySheetBody> {
  final _folderCtrl = TextEditingController();
  List<Map<String, dynamic>> _folders = [];
  List<Map<String, dynamic>> _images = [];
  int _totalImages = 0;
  int _unfiledCount = 0;
  String _activeFolder = 'all';
  bool _busy = false;
  String _msg = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _folderCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _busy = true);
    try {
      final res = await widget.api.getMediaLibrary(folderId: _activeFolder);
      if (!mounted) return;
      setState(() {
        _folders = ((res['folders'] as List<dynamic>?) ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _images = ((res['images'] as List<dynamic>?) ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _totalImages = (res['totalImages'] is num) ? (res['totalImages'] as num).toInt() : _images.length;
        _unfiledCount = (res['unfiledCount'] is num) ? (res['unfiledCount'] as num).toInt() : 0;
      });
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _createFolder() async {
    final name = _folderCtrl.text.trim();
    if (name.isEmpty) return;
    setState(() => _busy = true);
    try {
      final res = await widget.api.createMediaFolder(name);
      _folderCtrl.clear();
      final newId = res['folder']?['id']?.toString();
      if (newId != null && newId.isNotEmpty) _activeFolder = newId;
      await _load();
      if (mounted) setState(() => _msg = 'Carpeta "$name" creada.');
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _deleteFolder(String fid) async {
    setState(() => _busy = true);
    try {
      await widget.api.deleteMediaFolder(fid);
      if (_activeFolder == fid) _activeFolder = 'all';
      await _load();
      if (mounted) setState(() => _msg = 'Carpeta eliminada (tus imágenes siguen a salvo en "Sin carpeta").');
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _uploadImage() async {
    final picked = await FilePicker.platform.pickFiles(type: FileType.image, withData: true);
    if (picked == null || picked.files.isEmpty || picked.files.first.bytes == null) return;
    setState(() {
      _busy = true;
      _msg = 'Subiendo imagen a tu biblioteca...';
    });
    try {
      final f = picked.files.first;
      final folderArg = (_activeFolder != 'all' && _activeFolder != 'unfiled') ? _activeFolder : '';
      await widget.api.uploadMediaLibraryImage(bytes: f.bytes!, fileName: f.name, folderId: folderArg);
      await _load();
      if (mounted) setState(() => _msg = 'Imagen guardada en tu cuenta.');
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _moveImage(String imageId, String targetFolder) async {
    setState(() => _busy = true);
    try {
      await widget.api.moveMediaLibraryImage(imageId, targetFolder);
      await _load();
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _deleteImage(String imageId) async {
    setState(() => _busy = true);
    try {
      await widget.api.deleteMediaLibraryImage(imageId);
      await _load();
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final maxH = MediaQuery.of(context).size.height * 0.84;
    return SizedBox(
      height: maxH,
      child: Padding(
        padding: EdgeInsets.fromLTRB(16, 4, 16, MediaQuery.of(context).viewInsets.bottom + 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(CupertinoIcons.folder_fill, color: TrimixColors.pink, size: 20),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(widget.title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: TrimixColors.ink)),
                      Text(
                        '$_totalImages fotos en tu cuenta · ${_folders.length} carpetas',
                        style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted),
                      ),
                    ],
                  ),
                ),
                FilledButton.tonalIcon(
                  onPressed: _busy ? null : _uploadImage,
                  icon: const Icon(CupertinoIcons.cloud_upload, size: 15),
                  label: const Text('+ Subir', style: TextStyle(fontSize: 12)),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _folderCtrl,
                    decoration: const InputDecoration(
                      isDense: true,
                      hintText: 'Nueva carpeta (ej: Ofertas, Ropa)...',
                      contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: TrimixColors.ink),
                  onPressed: _busy ? null : _createFolder,
                  child: const Text('+ Carpeta', style: TextStyle(fontSize: 12)),
                ),
              ],
            ),
            const SizedBox(height: 10),
            SizedBox(
              height: 36,
              child: ListView(
                scrollDirection: Axis.horizontal,
                children: [
                  ChoiceChip(
                    selected: _activeFolder == 'all',
                    showCheckmark: false,
                    selectedColor: TrimixColors.pink,
                    label: Text('Todas ($_totalImages)', style: TextStyle(fontSize: 11.5, color: _activeFolder == 'all' ? Colors.white : TrimixColors.ink)),
                    onSelected: (_) {
                      setState(() => _activeFolder = 'all');
                      _load();
                    },
                  ),
                  const SizedBox(width: 6),
                  ChoiceChip(
                    selected: _activeFolder == 'unfiled',
                    showCheckmark: false,
                    selectedColor: TrimixColors.pink,
                    label: Text('Sin carpeta ($_unfiledCount)', style: TextStyle(fontSize: 11.5, color: _activeFolder == 'unfiled' ? Colors.white : TrimixColors.ink)),
                    onSelected: (_) {
                      setState(() => _activeFolder = 'unfiled');
                      _load();
                    },
                  ),
                  for (final f in _folders) ...[
                    const SizedBox(width: 6),
                    InputChip(
                      selected: _activeFolder == f['id'].toString(),
                      showCheckmark: false,
                      selectedColor: TrimixColors.pink,
                      label: Text(
                        '${f['name']} (${f['imageCount'] ?? 0})',
                        style: TextStyle(fontSize: 11.5, color: _activeFolder == f['id'].toString() ? Colors.white : TrimixColors.ink),
                      ),
                      deleteIcon: Icon(CupertinoIcons.xmark_circle_fill, size: 15, color: _activeFolder == f['id'].toString() ? Colors.white70 : TrimixColors.muted),
                      onSelected: (_) {
                        setState(() => _activeFolder = f['id'].toString());
                        _load();
                      },
                      onDeleted: () => _deleteFolder(f['id'].toString()),
                    ),
                  ],
                ],
              ),
            ),
            if (_msg.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(_msg, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep)),
            ],
            const SizedBox(height: 10),
            Expanded(
              child: _busy && _images.isEmpty
                  ? const Center(child: TrimixPulseLoader(label: 'Cargando biblioteca...', size: 42))
                  : _images.isEmpty
                      ? const Center(
                          child: Text(
                            'No hay imágenes en esta carpeta todavía.\nPulsa "+ Subir" arriba o sube una foto desde tus productos.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12.5, color: TrimixColors.muted),
                          ),
                        )
                      : GridView.builder(
                          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                            crossAxisCount: 2,
                            crossAxisSpacing: 10,
                            mainAxisSpacing: 10,
                            childAspectRatio: 0.78,
                          ),
                          itemCount: _images.length,
                          itemBuilder: (_, idx) {
                            final img = _images[idx];
                            final id = (img['id'] ?? '').toString();
                            final rawUrl = (img['url'] ?? '').toString();
                            final fullUrl = widget.api.resolveUrl(rawUrl);
                            final name = (img['originalName'] ?? 'Imagen').toString();
                            final curFolder = (img['folderId'] ?? '').toString();
                            final safeFolder = _folders.any((f) => f['id'].toString() == curFolder) ? curFolder : '';
                            return Container(
                              decoration: BoxDecoration(
                                color: TrimixColors.surface,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: TrimixColors.border),
                              ),
                              clipBehavior: Clip.antiAlias,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Expanded(
                                    child: GestureDetector(
                                      onTap: widget.selectMode ? () => Navigator.pop(context, rawUrl) : null,
                                      child: Image.network(
                                        fullUrl,
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, __, ___) => const Icon(CupertinoIcons.photo, color: TrimixColors.muted),
                                      ),
                                    ),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.stretch,
                                      children: [
                                        Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600)),
                                        const SizedBox(height: 4),
                                        DropdownButton<String>(
                                          value: safeFolder,
                                          isExpanded: true,
                                          isDense: true,
                                          underline: const SizedBox.shrink(),
                                          style: const TextStyle(fontSize: 11, color: TrimixColors.inkSoft),
                                          items: [
                                            const DropdownMenuItem(value: '', child: Text('Sin carpeta')),
                                            for (final f in _folders)
                                              DropdownMenuItem(value: f['id'].toString(), child: Text('📁 ${f['name']}', overflow: TextOverflow.ellipsis)),
                                          ],
                                          onChanged: (v) {
                                            if (v != null) _moveImage(id, v);
                                          },
                                        ),
                                        Row(
                                          children: [
                                            if (widget.selectMode)
                                              Expanded(
                                                child: FilledButton(
                                                  style: FilledButton.styleFrom(
                                                    backgroundColor: TrimixColors.pink,
                                                    padding: const EdgeInsets.symmetric(vertical: 4),
                                                    minimumSize: const Size(0, 28),
                                                  ),
                                                  onPressed: () => Navigator.pop(context, rawUrl),
                                                  child: const Text('Usar', style: TextStyle(fontSize: 11)),
                                                ),
                                              ),
                                            IconButton(
                                              visualDensity: VisualDensity.compact,
                                              onPressed: _busy ? null : () => _deleteImage(id),
                                              icon: const Icon(CupertinoIcons.trash, size: 15, color: TrimixColors.danger),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Muestra una gráfica 3D animosa tipo celebración por encima de toda la pantalla
/// cuando el usuario conecta exitosamente una página de Facebook / Instagram.
Future<void> showTrimixPageConnectedCelebration(
  BuildContext context, {
  required String pageName,
  String portfolioName = '',
  String igUsername = '',
}) async {
  if (!context.mounted) return;
  await showGeneralDialog<void>(
    context: context,
    barrierDismissible: true,
    barrierLabel: 'Página conectada exitosamente',
    barrierColor: Colors.transparent,
    transitionDuration: const Duration(milliseconds: 280),
    pageBuilder: (dialogCtx, _, __) {
      return TrimixPageConnectedCelebrationOverlay(
        pageName: pageName,
        portfolioName: portfolioName,
        igUsername: igUsername,
        onDismiss: () {
          if (Navigator.of(dialogCtx).canPop()) {
            Navigator.of(dialogCtx).pop();
          }
        },
      );
    },
    transitionBuilder: (_, anim, __, child) {
      return FadeTransition(
        opacity: CurvedAnimation(parent: anim, curve: Curves.easeOutCubic),
        child: child,
      );
    },
  );
}

class TrimixPageConnectedCelebrationOverlay extends StatefulWidget {
  final String pageName;
  final String portfolioName;
  final String igUsername;
  final VoidCallback onDismiss;

  const TrimixPageConnectedCelebrationOverlay({
    super.key,
    required this.pageName,
    this.portfolioName = '',
    this.igUsername = '',
    required this.onDismiss,
  });

  @override
  State<TrimixPageConnectedCelebrationOverlay> createState() =>
      _TrimixPageConnectedCelebrationOverlayState();
}

class _TrimixPageConnectedCelebrationOverlayState
    extends State<TrimixPageConnectedCelebrationOverlay>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  bool _dismissed = false;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 3800),
    );
    _ctrl.addStatusListener((st) {
      if (st == AnimationStatus.completed) {
        _close();
      }
    });
    _ctrl.forward();
  }

  void _close() {
    if (_dismissed || !mounted) return;
    _dismissed = true;
    widget.onDismiss();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cleanPage = widget.pageName.trim();
    final cleanPortfolio = widget.portfolioName.trim();
    final rawIg = widget.igUsername.trim();
    final cleanIg = rawIg.isEmpty ? '' : (rawIg.startsWith('@') ? rawIg : '@$rawIg');

    return Material(
      color: Colors.transparent,
      child: GestureDetector(
        onTap: _close,
        child: AnimatedBuilder(
          animation: _ctrl,
          builder: (_, __) {
            final t = _ctrl.value;
            final fadeOut = t > 0.88 ? (1.0 - ((t - 0.88) / 0.12)).clamp(0.0, 1.0) : 1.0;
            final entry = Curves.easeOutBack.transform((t / 0.24).clamp(0.0, 1.0));
            final textFade = Curves.easeOut.transform(((t - 0.08) / 0.18).clamp(0.0, 1.0));
            final ring1Scale = 0.45 + Curves.easeOutCubic.transform((t / 0.42).clamp(0.0, 1.0)) * 2.15;
            final ring1Alpha = (1.0 - (t / 0.44)).clamp(0.0, 0.78);
            final ring2T = ((t - 0.09) / 0.48).clamp(0.0, 1.0);
            final ring2Scale = 0.4 + Curves.easeOutCubic.transform(ring2T) * 2.4;
            final ring2Alpha = (1.0 - ring2T).clamp(0.0, 0.65);

            // Giro 3D de entrada seguido de flotación suave con perspectiva real
            final spinPhase = (t / 0.30).clamp(0.0, 1.0);
            final spinEase = Curves.easeOutCubic.transform(spinPhase);
            final rotY = spinPhase < 1.0
                ? (1.0 - spinEase) * (-math.pi * 1.15)
                : math.sin((t - 0.30) * math.pi * 3.0) * 0.14;
            final rotX = spinPhase < 1.0
                ? (1.0 - spinEase) * 0.38
                : math.cos((t - 0.30) * math.pi * 2.6) * 0.08;
            final floatY = spinPhase < 1.0
                ? 0.0
                : math.sin((t - 0.30) * math.pi * 3.2) * -6.0;

            final matrix3D = Matrix4.identity()
              ..setEntry(3, 2, 0.0016)
              ..rotateY(rotY)
              ..rotateX(rotX);

            return Opacity(
              opacity: fadeOut,
              child: Container(
                width: double.infinity,
                height: double.infinity,
                decoration: const BoxDecoration(
                  gradient: RadialGradient(
                    center: Alignment(-0.22, -0.32),
                    radius: 1.25,
                    colors: [
                      Color(0xF53B0C45),
                      Color(0xF50F0B1E),
                      Color(0xFA06060D),
                    ],
                  ),
                ),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    // Aura prismática rotatoria estilo apertura Trimix
                    Transform.rotate(
                      angle: t * math.pi * 2.2,
                      child: Container(
                        width: 310,
                        height: 310,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: SweepGradient(
                            colors: [
                              TrimixColors.pink.withValues(alpha: 0.30),
                              TrimixColors.violet.withValues(alpha: 0.28),
                              const Color(0xFF06B6D4).withValues(alpha: 0.26),
                              const Color(0xFFF59E0B).withValues(alpha: 0.22),
                              const Color(0xFF10B981).withValues(alpha: 0.24),
                              TrimixColors.pink.withValues(alpha: 0.30),
                            ],
                          ),
                        ),
                      ),
                    ),
                    // Halo expansivo 1 (Pink)
                    if (ring1Alpha > 0.01)
                      Transform.scale(
                        scale: ring1Scale,
                        child: Container(
                          width: 190,
                          height: 190,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: TrimixColors.pink.withValues(alpha: ring1Alpha),
                              width: 2.2,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: TrimixColors.violet.withValues(alpha: ring1Alpha * 0.55),
                                blurRadius: 42,
                                spreadRadius: 6,
                              ),
                            ],
                          ),
                        ),
                      ),
                    // Halo expansivo 2 (Cyan)
                    if (ring2Alpha > 0.01 && t > 0.09)
                      Transform.scale(
                        scale: ring2Scale,
                        child: Container(
                          width: 190,
                          height: 190,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: const Color(0xFF06B6D4).withValues(alpha: ring2Alpha),
                              width: 1.8,
                            ),
                          ),
                        ),
                      ),
                    // Partículas 3D de celebración
                    Positioned.fill(
                      child: IgnorePointer(
                        child: CustomPaint(
                          painter: _Celebration3DConfettiPainter(progress: t),
                        ),
                      ),
                    ),
                    // Núcleo central
                    SafeArea(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 28),
                        child: GestureDetector(
                          onTap: () {},
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Transform.translate(
                                offset: Offset(0, floatY),
                                child: Transform.scale(
                                  scale: 0.5 + 0.5 * entry,
                                  child: Transform(
                                    alignment: Alignment.center,
                                    transform: matrix3D,
                                    child: Stack(
                                      clipBehavior: Clip.none,
                                      children: [
                                        Container(
                                          width: 108,
                                          height: 108,
                                          padding: const EdgeInsets.all(16),
                                          decoration: BoxDecoration(
                                            gradient: const LinearGradient(
                                              begin: Alignment.topLeft,
                                              end: Alignment.bottomRight,
                                              colors: [Color(0xFFFFFFFF), Color(0xFFFDF2F8)],
                                            ),
                                            borderRadius: BorderRadius.circular(30),
                                            border: Border.all(
                                              color: Colors.white.withValues(alpha: 0.72),
                                              width: 1.5,
                                            ),
                                            boxShadow: [
                                              BoxShadow(
                                                color: TrimixColors.pink.withValues(alpha: 0.52),
                                                blurRadius: 38,
                                                offset: const Offset(0, 14),
                                              ),
                                              BoxShadow(
                                                color: const Color(0xFF06B6D4).withValues(alpha: 0.28),
                                                blurRadius: 24,
                                                spreadRadius: 2,
                                              ),
                                            ],
                                          ),
                                          child: Image.asset('assets/logo_trimix.png', fit: BoxFit.contain),
                                        ),
                                        Positioned(
                                          right: -8,
                                          bottom: -8,
                                          child: Container(
                                            width: 38,
                                            height: 38,
                                            decoration: BoxDecoration(
                                              shape: BoxShape.circle,
                                              gradient: const LinearGradient(
                                                colors: [Color(0xFF10B981), Color(0xFF06B6D4)],
                                              ),
                                              border: Border.all(color: const Color(0xFF120C22), width: 3),
                                              boxShadow: [
                                                BoxShadow(
                                                  color: const Color(0xFF10B981).withValues(alpha: 0.55),
                                                  blurRadius: 16,
                                                ),
                                              ],
                                            ),
                                            child: const Icon(
                                              CupertinoIcons.checkmark_alt,
                                              color: Colors.white,
                                              size: 20,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 24),
                              Opacity(
                                opacity: textFade,
                                child: Column(
                                  children: [
                                    const Text(
                                      'CONEXIÓN OFICIAL VERIFICADA',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        letterSpacing: 2.2,
                                        color: Color(0xFFF472B6),
                                      ),
                                    ),
                                    const SizedBox(height: 8),
                                    const Text(
                                      '¡Página conectada exitosamente!',
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        fontSize: 25,
                                        fontWeight: FontWeight.w800,
                                        color: Colors.white,
                                        letterSpacing: -0.4,
                                        height: 1.15,
                                      ),
                                    ),
                                    const SizedBox(height: 8),
                                    Text(
                                      cleanPage.isNotEmpty
                                          ? '"$cleanPage" quedó vinculada oficialmente en Trimix y lista para operar.'
                                          : 'Tu página quedó vinculada oficialmente en Trimix y lista para operar.',
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        fontSize: 14,
                                        color: Colors.white.withValues(alpha: 0.82),
                                        height: 1.42,
                                      ),
                                    ),
                                    if (cleanPage.isNotEmpty || cleanPortfolio.isNotEmpty || cleanIg.isNotEmpty) ...[
                                      const SizedBox(height: 14),
                                      Wrap(
                                        alignment: WrapAlignment.center,
                                        spacing: 8,
                                        runSpacing: 8,
                                        children: [
                                          if (cleanPage.isNotEmpty) _metaPill('Página: $cleanPage'),
                                          if (cleanPortfolio.isNotEmpty) _metaPill('Portafolio: $cleanPortfolio'),
                                          if (cleanIg.isNotEmpty) _metaPill('Instagram: $cleanIg'),
                                        ],
                                      ),
                                    ],
                                    const SizedBox(height: 18),
                                    Container(
                                      width: 164,
                                      height: 4,
                                      decoration: BoxDecoration(
                                        color: Colors.white.withValues(alpha: 0.16),
                                        borderRadius: BorderRadius.circular(999),
                                      ),
                                      child: Align(
                                        alignment: Alignment.centerLeft,
                                        child: FractionallySizedBox(
                                          widthFactor: t.clamp(0.0, 1.0),
                                          child: Container(
                                            decoration: BoxDecoration(
                                              borderRadius: BorderRadius.circular(999),
                                              gradient: const LinearGradient(
                                                colors: [
                                                  Color(0xFFEC4899),
                                                  Color(0xFF8B5CF6),
                                                  Color(0xFF06B6D4),
                                                  Color(0xFF10B981),
                                                ],
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                    const SizedBox(height: 18),
                                    GestureDetector(
                                      onTap: _close,
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 12),
                                        decoration: BoxDecoration(
                                          gradient: const LinearGradient(
                                            colors: [
                                              Color(0xFFF43F5E),
                                              Color(0xFFEC4899),
                                              Color(0xFF8B5CF6),
                                            ],
                                          ),
                                          borderRadius: BorderRadius.circular(999),
                                          boxShadow: [
                                            BoxShadow(
                                              color: TrimixColors.pink.withValues(alpha: 0.45),
                                              blurRadius: 22,
                                              offset: const Offset(0, 8),
                                            ),
                                          ],
                                        ),
                                        child: const Text(
                                          'Continuar',
                                          style: TextStyle(
                                            color: Colors.white,
                                            fontWeight: FontWeight.w700,
                                            fontSize: 14.5,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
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
    );
  }

  Widget _metaPill(String text) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.13),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.24)),
      ),
      child: Text(
        text,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _Celebration3DConfettiPainter extends CustomPainter {
  final double progress;

  const _Celebration3DConfettiPainter({required this.progress});

  static const _palette = <Color>[
    Color(0xFFEC4899),
    Color(0xFF8B5CF6),
    Color(0xFF06B6D4),
    Color(0xFFF59E0B),
    Color(0xFF10B981),
    Color(0xFFF43F5E),
    Color(0xFF38BDF8),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width * 0.5, size.height * 0.44);
    final maxR = math.min(size.width, size.height) * 0.46;

    for (int i = 0; i < 28; i++) {
      final delay = (i % 7) * 0.028;
      final localT = ((progress - delay) / 0.72).clamp(0.0, 1.0);
      if (localT <= 0.0 || localT >= 1.0) continue;

      final ease = Curves.easeOutCubic.transform(localT);
      final angle = (math.pi * 2 * i) / 28 + (i % 3) * 0.13;
      final dist = maxR * (0.42 + (i % 5) * 0.16) * ease;
      final gravity = localT * localT * 36.0;
      final dx = center.dx + math.cos(angle) * dist;
      final dy = center.dy + math.sin(angle) * dist * 0.88 + gravity - 16.0;

      // Escala de profundidad 3D simulada y rotación de cinta
      final zSpin = math.cos(localT * math.pi * (2.6 + (i % 3)));
      final alpha = localT < 0.18
          ? (localT / 0.18)
          : (localT > 0.72 ? (1.0 - (localT - 0.72) / 0.28) : 1.0);

      final color = _palette[i % _palette.length].withValues(alpha: alpha.clamp(0.0, 0.95));
      final paint = Paint()
        ..color = color
        ..style = PaintingStyle.fill;

      canvas.save();
      canvas.translate(dx, dy);
      canvas.rotate(angle + localT * (i.isEven ? 4.2 : -3.8));
      canvas.scale(1.0, (0.35 + 0.65 * zSpin.abs()));

      final w = 6.5 + (i % 4) * 2.6;
      final h = i % 3 == 0 ? w * 1.9 : w;
      if (i % 2 == 0) {
        canvas.drawCircle(Offset.zero, w * 0.48, paint);
      } else {
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromCenter(center: Offset.zero, width: w, height: h),
            const Radius.circular(2.5),
          ),
          paint,
        );
      }
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(covariant _Celebration3DConfettiPainter oldDelegate) =>
      oldDelegate.progress != progress;
}
