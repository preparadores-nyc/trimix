import 'dart:math';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart' show defaultTargetPlatform, kIsWeb;
import 'package:flutter/material.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class AuthAccountSheet extends StatefulWidget {
  final TrimixApiClient api;
  final Map<String, dynamic>? user;
  final Map<String, dynamic>? plan;
  final bool isGuest;
  final Future<void> Function() onAuthChanged;

  const AuthAccountSheet({
    super.key,
    required this.api,
    required this.user,
    required this.plan,
    required this.isGuest,
    required this.onAuthChanged,
  });

  @override
  State<AuthAccountSheet> createState() => _AuthAccountSheetState();
}

class _AuthAccountSheetState extends State<AuthAccountSheet> {
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  bool _isRegister = false;
  bool _busy = false;
  String _msg = '';

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _signInGoogleViaBrowserFallback() async {
    final rng = Random.secure();
    final nonce = List.generate(24, (_) => rng.nextInt(36).toRadixString(36)).join();
    final authUrl = Uri.parse('$kTrimixApiBase/mobile-google-auth?session=$nonce');
    if (mounted) {
      setState(() => _msg = 'Abriendo Google en el navegador... Al confirmar volverás automáticamente.');
    }
    await launchUrl(authUrl, mode: LaunchMode.externalApplication);
    for (int i = 0; i < 80; i++) {
      await Future.delayed(const Duration(milliseconds: 1800));
      if (!mounted) return;
      try {
        final poll = await widget.api.pollMobileGoogleSession(nonce);
        if (poll['ready'] == true && (poll['token'] ?? '').toString().isNotEmpty) {
          await widget.api.setToken(poll['token'].toString());
          await widget.onAuthChanged();
          if (mounted) Navigator.pop(context);
          return;
        }
      } catch (_) {}
    }
    if (mounted) {
      setState(() => _msg = 'Tiempo agotado esperando confirmación de Google. Intenta nuevamente.');
    }
  }

  Future<void> _signInGoogle() async {
    setState(() {
      _busy = true;
      _msg = 'Conectando con Google...';
    });
    try {
      final isIos = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
      final isAndroid = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
      if (isAndroid) {
        // Intentar Google Sign-In nativo primero; si el APK usa firma debug/efímera (ApiException: 10),
        // abrir automáticamente el flujo oficial en Chrome con retorno automático a Trimix.
        try {
          final gs = GoogleSignIn(
            scopes: const ['email', 'profile'],
            serverClientId: kTrimixWebGoogleClientId,
          );
          final acc = await gs.signIn();
          if (acc == null) {
            setState(() => _msg = 'Inicio de sesión cancelado.');
            return;
          }
          final auth = await acc.authentication;
          await widget.api.authGoogle(idToken: auth.idToken, accessToken: auth.accessToken);
          await widget.onAuthChanged();
          if (mounted) Navigator.pop(context);
          return;
        } catch (_) {
          await _signInGoogleViaBrowserFallback();
          return;
        }
      }
      final gs = GoogleSignIn(
        scopes: const ['email', 'profile'],
        clientId: kIsWeb
            ? kTrimixWebGoogleClientId
            : (isIos ? kTrimixIosGoogleClientId : null),
        serverClientId: kIsWeb ? null : kTrimixWebGoogleClientId,
      );
      final acc = await gs.signIn();
      if (acc == null) {
        setState(() => _msg = 'Inicio de sesión cancelado.');
        return;
      }
      final auth = await acc.authentication;
      await widget.api.authGoogle(idToken: auth.idToken, accessToken: auth.accessToken);
      await widget.onAuthChanged();
      if (mounted) Navigator.pop(context);
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickAndUploadAvatar() async {
    final res = await FilePicker.platform.pickFiles(type: FileType.image, withData: true);
    if (res == null || res.files.isEmpty || res.files.first.bytes == null) return;
    setState(() {
      _busy = true;
      _msg = 'Subiendo foto de perfil...';
    });
    try {
      await widget.api.uploadAvatar(bytes: res.files.first.bytes!, fileName: res.files.first.name);
      await widget.onAuthChanged();
      if (mounted) setState(() => _msg = 'Foto de perfil actualizada.');
    } catch (e) {
      if (mounted) setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _signInApple() async {
    setState(() {
      _busy = true;
      _msg = 'Conectando con Apple...';
    });
    try {
      final cred = await SignInWithApple.getAppleIDCredential(
        scopes: [AppleIDAuthorizationScopes.email, AppleIDAuthorizationScopes.fullName],
      );
      if ((cred.identityToken ?? '').isEmpty) {
        throw Exception('Apple no entregó credenciales válidas.');
      }
      await widget.api.authApple(
        identityToken: cred.identityToken!,
        givenName: cred.givenName,
        familyName: cred.familyName,
        email: cred.email,
      );
      await widget.onAuthChanged();
      if (mounted) Navigator.pop(context);
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submitEmail() async {
    setState(() {
      _busy = true;
      _msg = '';
    });
    try {
      if (_isRegister) {
        await widget.api.register(_nameCtrl.text.trim(), _emailCtrl.text.trim(), _passCtrl.text);
      } else {
        await widget.api.login(_emailCtrl.text.trim(), _passCtrl.text);
      }
      await widget.onAuthChanged();
      if (mounted) Navigator.pop(context);
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmDeleteAccount() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Eliminar mi cuenta'),
        content: const Text(
          'Esta acción eliminará permanentemente tu cuenta, páginas, PDFs y configuración en Trimix. ¿Deseas continuar?',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: TrimixColors.danger),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Eliminar definitivamente'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      await widget.api.deleteAccount();
      await widget.onAuthChanged();
      if (mounted) Navigator.pop(context);
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isApplePlatform = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 14, 20, MediaQuery.of(context).viewInsets.bottom + 24),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: TrimixColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                const TrimixBrandEmblem(size: 40),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.isGuest ? 'Inicia sesión en Trimix' : 'Mi cuenta Trimix',
                        style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w600, color: TrimixColors.ink),
                      ),
                      Text(
                        widget.isGuest ? 'Sincroniza tus páginas, plantillas y Reels' : 'Perfil, plan y configuración de cuenta',
                        style: const TextStyle(fontSize: 12, color: TrimixColors.muted),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),

            if (!widget.isGuest) ...[
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: GestureDetector(
                  onTap: _busy ? null : _pickAndUploadAvatar,
                  child: CircleAvatar(
                    radius: 24,
                    backgroundColor: TrimixColors.pink,
                    backgroundImage: (widget.user?['picture'] ?? '').toString().isNotEmpty
                        ? NetworkImage(widget.api.resolveUrl((widget.user?['picture'] ?? '').toString()))
                        : null,
                    child: (widget.user?['picture'] ?? '').toString().isEmpty
                        ? Text(
                            ((widget.user?['name'] ?? 'U').toString().isNotEmpty
                                    ? (widget.user?['name'] ?? 'U').toString()[0]
                                    : 'U')
                                .toUpperCase(),
                            style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
                          )
                        : null,
                  ),
                ),
                title: Text((widget.user?['name'] ?? 'Usuario').toString(), style: const TextStyle(fontWeight: FontWeight.w600)),
                subtitle: Text((widget.user?['email'] ?? '').toString()),
                trailing: TrimixStatusChip(
                  label: widget.plan?['isUnlimited'] == true
                      ? 'Admin Ilimitado'
                      : (widget.plan?['name'] ?? 'Activo').toString(),
                  color: TrimixColors.ok,
                ),
              ),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: _busy ? null : _pickAndUploadAvatar,
                  icon: const Icon(CupertinoIcons.camera, size: 16),
                  label: const Text('Cambiar foto de perfil'),
                ),
              ),
              const SizedBox(height: 14),
              OutlinedButton.icon(
                onPressed: _busy
                    ? null
                    : () async {
                        await widget.api.setToken('');
                        await widget.onAuthChanged();
                        if (context.mounted) Navigator.pop(context);
                      },
                icon: const Icon(Icons.logout),
                label: const Text('Cerrar sesión'),
              ),
              const SizedBox(height: 8),
              TextButton.icon(
                onPressed: _busy ? null : _confirmDeleteAccount,
                style: TextButton.styleFrom(foregroundColor: TrimixColors.danger),
                icon: const Icon(CupertinoIcons.trash, size: 16),
                label: const Text('Eliminar mi cuenta'),
              ),
            ] else ...[
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(minimumSize: const Size(double.infinity, 46)),
                onPressed: _busy ? null : _signInGoogle,
                icon: const Icon(Icons.g_mobiledata_rounded, size: 24),
                label: const Text('Continuar con Google', style: TextStyle(fontWeight: FontWeight.w500)),
              ),
              if (isApplePlatform) ...[
                const SizedBox(height: 8),
                FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: Colors.black,
                    minimumSize: const Size(double.infinity, 46),
                  ),
                  onPressed: _busy ? null : _signInApple,
                  icon: const Icon(Icons.apple, size: 20),
                  label: const Text('Continuar con Apple', style: TextStyle(fontWeight: FontWeight.w500)),
                ),
              ],
              const SizedBox(height: 16),
              const Divider(height: 1, color: TrimixColors.border),
              const SizedBox(height: 14),
              if (_isRegister) ...[
                TextField(
                  controller: _nameCtrl,
                  decoration: const InputDecoration(labelText: 'Tu nombre'),
                ),
                const SizedBox(height: 10),
              ],
              TextField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: 'Correo electrónico'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _passCtrl,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Contraseña'),
              ),
              const SizedBox(height: 14),
              TrimixGradientButton(
                label: _isRegister ? 'Crear cuenta' : 'Iniciar sesión',
                loading: _busy,
                onPressed: _submitEmail,
              ),
              TextButton(
                onPressed: () => setState(() => _isRegister = !_isRegister),
                child: Text(_isRegister ? '¿Ya tienes cuenta? Inicia sesión' : '¿Nuevo en Trimix? Crear cuenta'),
              ),
            ],

            if (_msg.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(_msg, style: const TextStyle(fontSize: 12.5, color: TrimixColors.pinkDeep, fontWeight: FontWeight.w600)),
            ],

            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                TextButton(
                  onPressed: () => launchUrl(Uri.parse('$kTrimixApiBase/privacidad.html'), mode: LaunchMode.externalApplication),
                  child: const Text('Privacidad', style: TextStyle(fontSize: 12)),
                ),
                const Text('·', style: TextStyle(color: TrimixColors.muted)),
                TextButton(
                  onPressed: () => launchUrl(Uri.parse('$kTrimixApiBase/terminos.html'), mode: LaunchMode.externalApplication),
                  child: const Text('Términos', style: TextStyle(fontSize: 12)),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
