import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/trimix_api.dart';
import '../widgets/trimix_ui.dart';

class ChatbotView extends StatefulWidget {
  final TrimixApiClient api;
  final List<Map<String, dynamic>> brands;
  final Map<String, dynamic>? activeBrand;
  final ValueChanged<String> onSelectBrand;
  final Future<void> Function() onRefresh;

  const ChatbotView({
    super.key,
    required this.api,
    required this.brands,
    required this.activeBrand,
    required this.onSelectBrand,
    required this.onRefresh,
  });

  @override
  State<ChatbotView> createState() => _ChatbotViewState();
}

class _ChatbotViewState extends State<ChatbotView> {
  bool _busy = false;
  bool _testing = false;
  bool _pagesExpanded = false;
  bool _personalityExpanded = false;
  bool _historyExpanded = false;

  String _loadedBrandId = '';
  String _feedback = '';
  Map<String, dynamic>? _requirements;

  bool _enabled = false;
  bool _chFb = true;
  bool _chIg = true;
  bool _chWa = false;
  bool _commentsEnabled = false;
  bool _commentsFb = true;
  bool _commentsIg = true;
  bool _commentsDm = false;
  bool _useChatbotPdfs = true;
  bool _useBrandCatalog = true;
  String _tone = 'amigable';

  final _waPhoneIdCtrl = TextEditingController();
  final _waDisplayCtrl = TextEditingController();
  final _welcomeCtrl = TextEditingController();
  final _instructionsCtrl = TextEditingController();
  final _testInputCtrl = TextEditingController();

  String _testChannel = 'facebook';
  String _testMode = 'dm';
  final List<Map<String, String>> _simMessages = <Map<String, String>>[
    {
      'role': 'bot',
      'text': '¡Hola! Escribe un mensaje o comentario de prueba para ver cómo responderá tu Chat Bot con IA usando el PDF de esta página.',
      'meta': 'Simulador IA gratuito',
    }
  ];

  @override
  void initState() {
    super.initState();
    _syncFromBrand(widget.activeBrand);
    _loadRequirements();
  }

  @override
  void didUpdateWidget(covariant ChatbotView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.activeBrand?['id'] != _loadedBrandId) {
      _syncFromBrand(widget.activeBrand);
      _loadRequirements();
    }
  }

  @override
  void dispose() {
    _waPhoneIdCtrl.dispose();
    _waDisplayCtrl.dispose();
    _welcomeCtrl.dispose();
    _instructionsCtrl.dispose();
    _testInputCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadRequirements() async {
    final bid = (widget.activeBrand?['id'] ?? '').toString();
    if (bid.isEmpty) return;
    try {
      final res = await widget.api.getBrandChatbot(bid);
      if (!mounted) return;
      if (res['requirements'] is Map) {
        setState(() => _requirements = Map<String, dynamic>.from(res['requirements'] as Map));
      }
    } catch (_) {}
  }

  void _syncFromBrand(Map<String, dynamic>? b) {
    _loadedBrandId = (b?['id'] ?? '').toString();
    final cb = (b?['chatbot'] as Map<String, dynamic>?) ?? {};
    final ch = (cb['channels'] as Map<String, dynamic>?) ?? {};
    final cm = (cb['comments'] as Map<String, dynamic>?) ?? {};
    final wa = (cb['whatsappConfig'] as Map<String, dynamic>?) ?? {};

    _enabled = cb['enabled'] == true;
    _chFb = ch['facebook'] != false;
    _chIg = ch['instagram'] != false;
    _chWa = ch['whatsapp'] == true;
    _commentsEnabled = cm['enabled'] == true;
    _commentsFb = cm['facebook'] != false;
    _commentsIg = cm['instagram'] != false;
    _commentsDm = cm['replyInPrivateDm'] == true;
    _useChatbotPdfs = cb['useChatbotPdfs'] != false;
    _useBrandCatalog = cb['useBrandCatalog'] != false;
    _tone = (cb['tone'] ?? 'amigable').toString();
    _waPhoneIdCtrl.text = (wa['phoneNumberId'] ?? '').toString();
    _waDisplayCtrl.text = (wa['displayPhone'] ?? '').toString();
    _welcomeCtrl.text = (cb['welcomeMessage'] ?? '').toString();
    _instructionsCtrl.text = (cb['customInstructions'] ?? '').toString();
  }

  Future<void> _saveConfig({bool resubscribeMeta = false}) async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _busy = true;
      _feedback = 'Guardando ajustes del Chat Bot...';
    });
    try {
      final res = await widget.api.saveBrandChatbot(b['id'].toString(), {
        'enabled': _enabled,
        'channels': {
          'facebook': _chFb,
          'instagram': _chIg,
          'whatsapp': _chWa,
        },
        'comments': {
          'enabled': _commentsEnabled,
          'facebook': _commentsFb,
          'instagram': _commentsIg,
          'replyInPrivateDm': _commentsDm,
        },
        'whatsappConfig': {
          'phoneNumberId': _waPhoneIdCtrl.text.trim(),
          'displayPhone': _waDisplayCtrl.text.trim(),
        },
        'useChatbotPdfs': _useChatbotPdfs,
        'useBrandCatalog': _useBrandCatalog,
        'tone': _tone,
        'welcomeMessage': _welcomeCtrl.text.trim(),
        'customInstructions': _instructionsCtrl.text.trim(),
        if (resubscribeMeta) 'resubscribeMeta': true,
      });
      await widget.onRefresh();
      final req = res['requirements'] as Map<String, dynamic>?;
      if (mounted) {
        setState(() {
          if (req != null) _requirements = Map<String, dynamic>.from(req);
          if (_enabled) {
            _feedback = req?['overallStatus'] == 'ready'
                ? '✓ Chat Bot encendido y listo para responder en esta página.'
                : '✓ Chat Bot encendido. Revisa los requisitos marcados abajo para habilitar respuestas en vivo.';
          } else {
            _feedback = '✓ Chat Bot guardado y apagado.';
          }
        });
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _connectMetaChatbot() async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() {
      _busy = true;
      _feedback = 'Abriendo autorización oficial Meta para Chat Bot...';
    });
    try {
      final url = await widget.api.getChatbotOAuthStartUrl(
        b['id'].toString(),
        mobileChannel: !kIsWeb,
      );
      if (url.isEmpty) throw Exception('No se pudo generar el enlace Meta OAuth.');
      await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      if (mounted) {
        setState(() => _feedback = 'Autoriza tu página en Meta y regresa para encender tu Chat Bot.');
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _uploadPdf() async {
    final b = widget.activeBrand;
    if (b == null) return;
    final picked = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf'],
      withData: true,
    );
    if (picked == null || picked.files.isEmpty) return;
    final f = picked.files.first;
    final bytes = f.bytes;
    if (bytes == null || bytes.isEmpty) {
      setState(() => _feedback = 'No se pudo leer el archivo PDF seleccionado.');
      return;
    }
    setState(() {
      _busy = true;
      _feedback = 'Analizando PDF "${f.name}" para el Chat Bot...';
    });
    try {
      final res = await widget.api.uploadChatbotPdf(
        brandId: b['id'].toString(),
        bytes: bytes,
        fileName: f.name,
      );
      await widget.onRefresh();
      if (mounted) {
        final cnt = res['doc']?['productsCount'] ?? 0;
        setState(() => _feedback = '✓ PDF "${f.name}" cargado ($cnt productos/datos detectados).');
      }
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _deletePdf(String docId, String fileName) async {
    final b = widget.activeBrand;
    if (b == null) return;
    setState(() => _busy = true);
    try {
      await widget.api.deleteChatbotPdf(b['id'].toString(), docId);
      await widget.onRefresh();
      if (mounted) setState(() => _feedback = 'PDF "$fileName" quitado del Chat Bot.');
    } catch (e) {
      if (mounted) setState(() => _feedback = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String get _simThreadId => 'sim:$_testChannel:$_testMode';

  Future<void> _resetConversation() async {
    final b = widget.activeBrand;
    if (b == null || _testing) return;
    setState(() {
      _simMessages
        ..clear()
        ..add({
          'role': 'bot',
          'text': 'Nueva conversación iniciada. Escribe el primer mensaje de un cliente para probar el hilo continuo (sin volver a saludar en los siguientes mensajes).',
          'meta': 'Simulador IA gratuito · Memoria activa',
        });
    });
    try {
      await widget.api.testBrandChatbot(
        b['id'].toString(),
        message: '',
        channel: _testChannel,
        mode: _testMode,
        threadId: _simThreadId,
        reset: true,
      );
    } catch (_) {}
  }

  Future<void> _sendTest() async {
    final b = widget.activeBrand;
    final msg = _testInputCtrl.text.trim();
    if (b == null || msg.isEmpty || _testing) return;
    _testInputCtrl.clear();
    setState(() {
      _testing = true;
      _simMessages.add({'role': 'user', 'text': msg, 'meta': '$_testChannel · $_testMode'});
    });
    try {
      final res = await widget.api.testBrandChatbot(
        b['id'].toString(),
        message: msg,
        channel: _testChannel,
        mode: _testMode,
        threadId: _simThreadId,
      );
      final sources = ((res['matchedSources'] as List<dynamic>?) ?? []).map((e) => e.toString()).toList();
      final turnNum = res['turnNumber'] ?? 1;
      if (mounted) {
        setState(() {
          _simMessages.add({
            'role': 'bot',
            'text': (res['reply'] ?? '').toString(),
            'meta': sources.isNotEmpty
                ? 'Turno $turnNum · Fuentes: ${sources.join(", ")}'
                : 'Turno $turnNum · IA gratuita Trimix',
          });
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _simMessages.add({'role': 'bot', 'text': 'Error: $e', 'meta': 'Simulador'});
        });
      }
    } finally {
      if (mounted) setState(() => _testing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.activeBrand;
    final cb = (b?['chatbot'] as Map<String, dynamic>?) ?? {};
    final creds = (b?['credentials'] as Map<String, dynamic>?) ?? {};
    final fb = (creds['facebook'] as Map<String, dynamic>?) ?? {};
    final ig = (creds['instagram'] as Map<String, dynamic>?) ?? {};
    final docs = ((cb['knowledgeDocs'] as List<dynamic>?) ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    final logs = ((cb['recentLogs'] as List<dynamic>?) ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    final activeName = (fb['oauthPageName']?.toString().isNotEmpty == true)
        ? fb['oauthPageName'].toString()
        : (b?['name'] ?? 'Mi Página').toString();

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        TrimixSectionHeader(
          kicker: 'Atención automática 24/7',
          title: 'Chat Bot IA',
          subtitle: 'Responde automáticamente mensajes de Business Suite (Facebook, Instagram, WhatsApp) y comentarios usando el PDF de cada página.',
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

        // Selector colapsable de páginas (aislado una por una)
        Container(
          decoration: BoxDecoration(
            color: TrimixColors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: TrimixColors.border),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              InkWell(
                onTap: () => setState(() => _pagesExpanded = !_pagesExpanded),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('Página seleccionada para Chat Bot', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: TrimixColors.ink)),
                            Text(activeName, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: TrimixColors.pinkDeep)),
                          ],
                        ),
                      ),
                      Icon(_pagesExpanded ? CupertinoIcons.chevron_up : CupertinoIcons.chevron_down, size: 16, color: TrimixColors.muted),
                    ],
                  ),
                ),
              ),
              if (_pagesExpanded) ...[
                const Divider(height: 1, color: TrimixColors.border),
                Padding(
                  padding: const EdgeInsets.all(10),
                  child: Column(
                    children: widget.brands.map((br) {
                      final isSel = br['id'] == b?['id'];
                      final brCb = (br['chatbot'] as Map<String, dynamic>?) ?? {};
                      final isOn = brCb['enabled'] == true;
                      final brName = (br['credentials']?['facebook']?['oauthPageName']?.toString().isNotEmpty == true)
                          ? br['credentials']['facebook']['oauthPageName'].toString()
                          : (br['name'] ?? 'Página').toString();
                      final brPort = (br['metaPortfolioName'] ?? br['credentials']?['facebook']?['oauthPortfolioName'] ?? '').toString();
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(11),
                          onTap: () => widget.onSelectBrand(br['id'].toString()),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                            decoration: BoxDecoration(
                              color: isSel ? TrimixColors.pink.withValues(alpha: 0.08) : TrimixColors.bg,
                              borderRadius: BorderRadius.circular(11),
                              border: Border.all(color: isSel ? TrimixColors.pink.withValues(alpha: 0.5) : TrimixColors.border),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  width: 9,
                                  height: 9,
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    color: isOn ? TrimixColors.ok : TrimixColors.border,
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(brName, style: TextStyle(fontSize: 13.5, fontWeight: isSel ? FontWeight.w700 : FontWeight.w600)),
                                      if (brPort.isNotEmpty)
                                        Text(brPort, style: const TextStyle(fontSize: 11, color: TrimixColors.muted)),
                                    ],
                                  ),
                                ),
                                TrimixStatusChip(
                                  label: isOn ? 'Encendido' : 'Apagado',
                                  color: isOn ? TrimixColors.ok : TrimixColors.muted,
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ],
            ],
          ),
        ),

        const SizedBox(height: 16),

        // Interruptor maestro Encender / Apagar
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: _enabled ? TrimixColors.ok.withValues(alpha: 0.08) : TrimixColors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: _enabled ? TrimixColors.ok.withValues(alpha: 0.45) : TrimixColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _enabled ? 'Chat Bot encendido' : 'Chat Bot apagado',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: _enabled ? TrimixColors.ok : TrimixColors.ink,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Atención automática exclusiva para "$activeName"',
                          style: const TextStyle(fontSize: 12, color: TrimixColors.muted),
                        ),
                      ],
                    ),
                  ),
                  Switch.adaptive(
                    value: _enabled,
                    activeTrackColor: TrimixColors.ok,
                    onChanged: _busy
                        ? null
                        : (v) {
                            setState(() => _enabled = v);
                            _saveConfig(resubscribeMeta: v);
                          },
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _busy ? null : _connectMetaChatbot,
                      icon: const Icon(CupertinoIcons.link, size: 16),
                      label: const Text('Conectar Meta Bot', style: TextStyle(fontSize: 12.5)),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: TrimixColors.pink),
                      onPressed: _busy ? null : () => _saveConfig(),
                      child: const Text('Guardar', style: TextStyle(fontSize: 13)),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),

        if (_feedback.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(_feedback, style: const TextStyle(fontSize: 12.5, color: TrimixColors.pinkDeep, fontWeight: FontWeight.w600)),
        ],

        const SizedBox(height: 18),
        const Text('Canales de respuesta (1, 2 o los 3)', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: TrimixColors.ink)),
        const SizedBox(height: 4),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('Facebook Messenger', style: TextStyle(fontWeight: FontWeight.w500)),
          subtitle: Text(fb['oauthConnected'] == true ? 'Conectado: ${fb['oauthPageName']}' : 'Bandeja de entrada Business Suite', style: const TextStyle(fontSize: 12)),
          value: _chFb,
          onChanged: (v) => setState(() => _chFb = v),
        ),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('Instagram Direct (DM)', style: TextStyle(fontWeight: FontWeight.w500)),
          subtitle: Text(ig['oauthConnected'] == true ? 'Conectado: ${ig['oauthUsername']}' : 'Mensajes directos Instagram Profesional', style: const TextStyle(fontSize: 12)),
          value: _chIg,
          onChanged: (v) => setState(() => _chIg = v),
        ),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('WhatsApp Business (Beta)', style: TextStyle(fontWeight: FontWeight.w500)),
          subtitle: const Text('WhatsApp Cloud API de Meta', style: TextStyle(fontSize: 12)),
          value: _chWa,
          onChanged: (v) => setState(() => _chWa = v),
        ),
        if (_chWa) ...[
          const SizedBox(height: 6),
          TextField(
            controller: _waPhoneIdCtrl,
            decoration: const InputDecoration(
              labelText: 'WhatsApp Phone Number ID (Meta Developers)',
              hintText: 'Ej: 109283746512345',
            ),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _waDisplayCtrl,
            decoration: const InputDecoration(
              labelText: 'Número WhatsApp visible',
              hintText: 'Ej: +56 9 1234 5678',
            ),
          ),
        ],

        const Divider(height: 24, color: TrimixColors.border),

        // Comentarios en publicaciones
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          activeTrackColor: TrimixColors.pink,
          title: const Text('Responder comentarios con IA', style: TextStyle(fontWeight: FontWeight.w600)),
          subtitle: const Text('Responde consultas en comentarios de posts y Reels.', style: TextStyle(fontSize: 12)),
          value: _commentsEnabled,
          onChanged: (v) => setState(() => _commentsEnabled = v),
        ),
        if (_commentsEnabled) ...[
          CheckboxListTile(
            dense: true,
            contentPadding: const EdgeInsets.only(left: 8),
            activeColor: TrimixColors.pink,
            title: const Text('Comentarios de Facebook', style: TextStyle(fontSize: 13)),
            value: _commentsFb,
            onChanged: (v) => setState(() => _commentsFb = v == true),
          ),
          CheckboxListTile(
            dense: true,
            contentPadding: const EdgeInsets.only(left: 8),
            activeColor: TrimixColors.pink,
            title: const Text('Comentarios de Instagram', style: TextStyle(fontSize: 13)),
            value: _commentsIg,
            onChanged: (v) => setState(() => _commentsIg = v == true),
          ),
          CheckboxListTile(
            dense: true,
            contentPadding: const EdgeInsets.only(left: 8),
            activeColor: TrimixColors.pink,
            title: const Text('Invitar a continuar por DM privado', style: TextStyle(fontSize: 13)),
            value: _commentsDm,
            onChanged: (v) => setState(() => _commentsDm = v == true),
          ),
        ],

        const Divider(height: 24, color: TrimixColors.border),

        // Fuentes de conocimiento del Chat Bot (1 o ambas) + PDFs con Ver y Descargar
        Row(
          children: [
            const Expanded(
              child: Text('De qué hablará el bot (elige 1 o ambas)', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: TrimixColors.ink)),
            ),
            TextButton.icon(
              onPressed: _busy ? null : _uploadPdf,
              icon: const Icon(CupertinoIcons.doc_fill, size: 16),
              label: const Text('Subir PDF'),
            ),
          ],
        ),
        CheckboxListTile(
          dense: true,
          contentPadding: EdgeInsets.zero,
          activeColor: TrimixColors.pink,
          title: const Text('Usar PDF(s) subidos en el Chat Bot', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
          subtitle: const Text('Responde usando los documentos subidos aquí abajo.', style: TextStyle(fontSize: 11.5)),
          value: _useChatbotPdfs,
          onChanged: (v) {
            setState(() => _useChatbotPdfs = v == true);
            _saveConfig();
          },
        ),
        CheckboxListTile(
          dense: true,
          contentPadding: EdgeInsets.zero,
          activeColor: TrimixColors.pink,
          title: const Text('Usar lo que ya se sabe de esta página', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
          subtitle: const Text('Incluye el catálogo, análisis web y PDFs de la sección de Negocio/Diseño.', style: TextStyle(fontSize: 11.5)),
          value: _useBrandCatalog,
          onChanged: (v) {
            setState(() => _useBrandCatalog = v == true);
            _saveConfig();
          },
        ),
        if (!_useChatbotPdfs && !_useBrandCatalog)
          const Padding(
            padding: EdgeInsets.only(bottom: 8),
            child: Text(
              'Activa al menos una fuente para que el bot tenga información de tu negocio.',
              style: TextStyle(fontSize: 12, color: TrimixColors.danger, fontWeight: FontWeight.w600),
            ),
          ),
        if (docs.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 6),
            child: Text('Aún no subes un PDF dedicado al Chat Bot de esta página.', style: TextStyle(fontSize: 12, color: TrimixColors.muted)),
          )
        else
          ...docs.map((d) {
            final docId = d['id'].toString();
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
                      const Icon(CupertinoIcons.doc_text_fill, size: 18, color: TrimixColors.pink),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text((d['fileName'] ?? 'conocimiento.pdf').toString(), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                            Text('${d['numPages'] ?? 1} pág. · ${d['productsCount'] ?? 0} productos', style: const TextStyle(fontSize: 11.5, color: TrimixColors.muted)),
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
                          final url = widget.api.buildChatbotPdfUrl(bid, docId, download: false);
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
                          final url = widget.api.buildChatbotPdfUrl(bid, docId, download: true);
                          launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
                        },
                        icon: const Icon(CupertinoIcons.arrow_down_circle, size: 14),
                        label: const Text('Descargar', style: TextStyle(fontSize: 12)),
                      ),
                      const Spacer(),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        onPressed: _busy ? null : () => _deletePdf(docId, (d['fileName'] ?? '').toString()),
                        icon: const Icon(CupertinoIcons.trash, size: 16, color: TrimixColors.danger),
                      ),
                    ],
                  ),
                ],
              ),
            );
          }),

        const SizedBox(height: 12),

        // Personalidad e instrucciones (más amplia y auto-expandible al escribir)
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
                title: const Text('Personalidad e instrucciones del bot', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5)),
                subtitle: const Text('Amplio · Se expande automáticamente al escribir', style: TextStyle(fontSize: 11.5)),
                trailing: Icon(_personalityExpanded ? CupertinoIcons.chevron_up : CupertinoIcons.chevron_down, size: 16),
                onTap: () => setState(() => _personalityExpanded = !_personalityExpanded),
              ),
              if (_personalityExpanded)
                Padding(
                  padding: const EdgeInsets.fromLTRB(14, 4, 14, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      DropdownButtonFormField<String>(
                        initialValue: _tone,
                        decoration: const InputDecoration(labelText: 'Tono de atención'),
                        items: const [
                          DropdownMenuItem(value: 'amigable', child: Text('Cercano y amigable')),
                          DropdownMenuItem(value: 'profesional', child: Text('Profesional y directo')),
                          DropdownMenuItem(value: 'ventas', child: Text('Vendedor consultivo')),
                          DropdownMenuItem(value: 'soporte', child: Text('Soporte técnico / ayuda')),
                        ],
                        onChanged: (v) {
                          if (v != null) setState(() => _tone = v);
                        },
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _welcomeCtrl,
                        minLines: 2,
                        maxLines: null,
                        keyboardType: TextInputType.multiline,
                        decoration: const InputDecoration(
                          labelText: 'Saludo inicial (opcional)',
                          alignLabelWithHint: true,
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _instructionsCtrl,
                        minLines: 6,
                        maxLines: null,
                        keyboardType: TextInputType.multiline,
                        style: const TextStyle(fontSize: 14, height: 1.48),
                        decoration: const InputDecoration(
                          labelText: 'Personalidad, reglas e instrucciones del bot',
                          hintText: 'Escribe con libertad cómo debe comportarse tu bot, precios, garantías, horarios, qué evitar y cuándo derivar a WhatsApp. El cuadro crece automáticamente al escribir...',
                          alignLabelWithHint: true,
                          contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),

        const SizedBox(height: 16),

        // Probador en vivo del Chat Bot
        Row(
          children: [
            const Expanded(
              child: Text('Probar Chat Bot en vivo', style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: TrimixColors.ink)),
            ),
            TextButton.icon(
              onPressed: _testing ? null : _resetConversation,
              icon: const Icon(CupertinoIcons.refresh, size: 14),
              label: const Text('Nueva conversación', style: TextStyle(fontSize: 12)),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: TrimixColors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: TrimixColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _testChannel,
                      isDense: true,
                      decoration: const InputDecoration(labelText: 'Canal'),
                      items: const [
                        DropdownMenuItem(value: 'facebook', child: Text('Facebook')),
                        DropdownMenuItem(value: 'instagram', child: Text('Instagram')),
                        DropdownMenuItem(value: 'whatsapp', child: Text('WhatsApp')),
                      ],
                      onChanged: (v) {
                        if (v != null) setState(() => _testChannel = v);
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _testMode,
                      isDense: true,
                      decoration: const InputDecoration(labelText: 'Tipo'),
                      items: const [
                        DropdownMenuItem(value: 'dm', child: Text('Inbox / DM')),
                        DropdownMenuItem(value: 'comment', child: Text('Comentario')),
                      ],
                      onChanged: (v) {
                        if (v != null) setState(() => _testMode = v);
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              ...(_simMessages.length > 10 ? _simMessages.sublist(_simMessages.length - 10) : _simMessages).map((m) {
                final isUser = m['role'] == 'user';
                return Align(
                  alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
                  child: Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                    constraints: const BoxConstraints(maxWidth: 280),
                    decoration: BoxDecoration(
                      color: isUser ? TrimixColors.pink : TrimixColors.bg,
                      borderRadius: BorderRadius.circular(13),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          m['text'] ?? '',
                          style: TextStyle(fontSize: 13, color: isUser ? Colors.white : TrimixColors.ink, height: 1.38),
                        ),
                        if ((m['meta'] ?? '').isNotEmpty) ...[
                          const SizedBox(height: 3),
                          Text(
                            m['meta']!,
                            style: TextStyle(fontSize: 10.5, color: isUser ? Colors.white70 : TrimixColors.muted),
                          ),
                        ],
                      ],
                    ),
                  ),
                );
              }),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _testInputCtrl,
                      onSubmitted: (_) => _sendTest(),
                      decoration: const InputDecoration(
                        hintText: 'Ej: ¿Cuánto cuesta y cómo pido?',
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: TrimixColors.pink),
                    onPressed: _testing ? null : _sendTest,
                    icon: _testing
                        ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(CupertinoIcons.paperplane_fill, size: 17, color: Colors.white),
                  ),
                ],
              ),
            ],
          ),
        ),

        const SizedBox(height: 12),

        // Requisitos claros para esta página (sin exponer backend)
        if (_requirements != null) ...[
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
          const SizedBox(height: 12),
        ],

        // Historial reciente de respuestas automáticas (colapsable)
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
                title: const Text('Historial de respuestas automáticas', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5)),
                subtitle: Text(
                  logs.isEmpty ? 'Aún no hay respuestas registradas' : '${logs.length} interacciones recientes',
                  style: const TextStyle(fontSize: 11.5),
                ),
                trailing: Icon(_historyExpanded ? CupertinoIcons.chevron_up : CupertinoIcons.chevron_down, size: 16),
                onTap: () => setState(() => _historyExpanded = !_historyExpanded),
              ),
              if (_historyExpanded)
                Padding(
                  padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                  child: logs.isEmpty
                      ? const Text('Cuando lleguen mensajes a esta página y estén los permisos activos, verás aquí las respuestas enviadas.', style: TextStyle(fontSize: 12, color: TrimixColors.muted))
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: logs.take(6).map((l) => Container(
                                margin: const EdgeInsets.only(bottom: 6),
                                padding: const EdgeInsets.all(9),
                                decoration: BoxDecoration(
                                  color: TrimixColors.bg,
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '[${(l['channel'] ?? 'meta').toString().toUpperCase()}] ${l['userMessage'] ?? ''}',
                                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      '↳ ${l['botReply'] ?? ''}',
                                      style: const TextStyle(fontSize: 11.5, color: TrimixColors.inkSoft),
                                    ),
                                  ],
                                ),
                              )).toList(),
                        ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
