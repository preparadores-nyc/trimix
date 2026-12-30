import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

const String kTrimixApiBase = 'https://trimix-production.up.railway.app';
const String kTrimixWebGoogleClientId =
    '3357726680-6he2hok3m45vlfm7g8jqju2haei721ss.apps.googleusercontent.com';
const String kTrimixIosGoogleClientId =
    '3357726680-79e5vktnui4ul6pitd0i0vvteefjrn84.apps.googleusercontent.com';

class TrimixApiException implements Exception {
  final String message;
  final String? code;
  final String? recommendedPlan;

  TrimixApiException(this.message, {this.code, this.recommendedPlan});

  @override
  String toString() => message;
}

class TrimixApiClient {
  static const _tokenKey = 'trimix_native_token';
  static const _activeBrandKey = 'trimix_native_active_brand';

  String _token = '';
  String _activeBrandId = '';

  String get token => _token;
  String get activeBrandId => _activeBrandId;
  bool get isLoggedIn => _token.isNotEmpty;

  Future<void> loadSavedSession() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      _token = prefs.getString(_tokenKey) ?? '';
      _activeBrandId = prefs.getString(_activeBrandKey) ?? '';
    } catch (_) {}
  }

  Future<void> setToken(String token) async {
    _token = token;
    try {
      final prefs = await SharedPreferences.getInstance();
      if (token.isEmpty) {
        await prefs.remove(_tokenKey);
      } else {
        await prefs.setString(_tokenKey, token);
      }
    } catch (_) {}
  }

  Future<void> setActiveBrandId(String brandId) async {
    _activeBrandId = brandId;
    try {
      final prefs = await SharedPreferences.getInstance();
      if (brandId.isEmpty) {
        await prefs.remove(_activeBrandKey);
      } else {
        await prefs.setString(_activeBrandKey, brandId);
      }
    } catch (_) {}
  }

  String resolveUrl(String raw) {
    final s = raw.trim();
    if (s.isEmpty) return '$kTrimixApiBase/assets/trimix-symbol.png';
    if (s.startsWith('http://') || s.startsWith('https://')) return s;
    return '$kTrimixApiBase${s.startsWith('/') ? '' : '/'}$s';
  }

  Map<String, String> _headers({bool json = true}) => {
        if (json) 'Content-Type': 'application/json',
        if (_token.isNotEmpty) 'Authorization': 'Bearer $_token',
      };

  Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Duration timeout = const Duration(seconds: 30),
  }) async {
    final uri = Uri.parse('$kTrimixApiBase$path');
    late http.Response resp;
    if (method == 'GET') {
      resp = await http.get(uri, headers: _headers(json: false)).timeout(timeout);
    } else if (method == 'POST') {
      resp = await http
          .post(uri, headers: _headers(), body: jsonEncode(body ?? {}))
          .timeout(timeout);
    } else if (method == 'PUT') {
      resp = await http
          .put(uri, headers: _headers(), body: jsonEncode(body ?? {}))
          .timeout(timeout);
    } else if (method == 'PATCH') {
      resp = await http
          .patch(uri, headers: _headers(), body: jsonEncode(body ?? {}))
          .timeout(timeout);
    } else if (method == 'DELETE') {
      resp = await http.delete(uri, headers: _headers(json: false)).timeout(timeout);
    } else {
      throw TrimixApiException('Método no soportado: $method');
    }

    Map<String, dynamic> data;
    try {
      data = jsonDecode(resp.body) as Map<String, dynamic>;
    } catch (_) {
      throw TrimixApiException('Error de conexión (${resp.statusCode}).');
    }

    if (resp.statusCode >= 400 || data['ok'] == false) {
      throw TrimixApiException(
        (data['error'] ?? 'Error ${resp.statusCode}').toString(),
        code: data['code']?.toString(),
        recommendedPlan: data['recommendedPlan']?.toString(),
      );
    }
    return data;
  }

  Future<Map<String, dynamic>> _uploadMultipart(
    String path, {
    required String fieldName,
    required Uint8List bytes,
    required String fileName,
    Map<String, String>? fields,
    Duration timeout = const Duration(seconds: 60),
  }) async {
    final uri = Uri.parse('$kTrimixApiBase$path');
    final req = http.MultipartRequest('POST', uri);
    if (_token.isNotEmpty) {
      req.headers['Authorization'] = 'Bearer $_token';
    }
    if (fields != null) req.fields.addAll(fields);
    req.files.add(http.MultipartFile.fromBytes(fieldName, bytes, filename: fileName));
    final streamed = await req.send().timeout(timeout);
    final resp = await http.Response.fromStream(streamed);
    Map<String, dynamic> data;
    try {
      data = jsonDecode(resp.body) as Map<String, dynamic>;
    } catch (_) {
      throw TrimixApiException('Error subiendo archivo (${resp.statusCode}).');
    }
    if (resp.statusCode >= 400 || data['ok'] == false) {
      throw TrimixApiException((data['error'] ?? 'No se pudo subir el archivo.').toString());
    }
    return data;
  }

  // ---- Auth & Cuenta ----
  Future<Map<String, dynamic>> getAuthConfig() => _request('GET', '/api/auth/config');
  Future<Map<String, dynamic>> getMe() => _request('GET', '/api/auth/me');

  Future<Map<String, dynamic>> register(String name, String email, String password) async {
    final res = await _request('POST', '/api/auth/register', body: {
      'name': name,
      'email': email,
      'password': password,
    });
    if (res['token'] != null) await setToken(res['token'].toString());
    return res;
  }

  Future<Map<String, dynamic>> login(String email, String password) async {
    final res = await _request('POST', '/api/auth/login', body: {
      'email': email,
      'password': password,
    });
    if (res['token'] != null) await setToken(res['token'].toString());
    return res;
  }

  Future<Map<String, dynamic>> authGoogle({String? idToken, String? accessToken}) async {
    final res = await _request('POST', '/api/auth/google', body: {
      if (idToken != null && idToken.isNotEmpty) 'idToken': idToken,
      if (accessToken != null && accessToken.isNotEmpty) 'accessToken': accessToken,
    });
    if (res['token'] != null) await setToken(res['token'].toString());
    return res;
  }

  Future<Map<String, dynamic>> authApple({
    required String identityToken,
    String? givenName,
    String? familyName,
    String? email,
  }) async {
    final res = await _request('POST', '/api/auth/apple', body: {
      'identityToken': identityToken,
      if (givenName != null) 'givenName': givenName,
      if (familyName != null) 'familyName': familyName,
      if (email != null) 'email': email,
    });
    if (res['token'] != null) await setToken(res['token'].toString());
    return res;
  }

  Future<void> deleteAccount() async {
    await _request('DELETE', '/api/auth/account');
    await setToken('');
    await setActiveBrandId('');
  }

  Future<Map<String, dynamic>> uploadAvatar({
    required Uint8List bytes,
    required String fileName,
  }) =>
      _uploadMultipart(
        '/api/auth/avatar',
        fieldName: 'avatar',
        bytes: bytes,
        fileName: fileName,
      );

  Future<Map<String, dynamic>> pollMobileGoogleSession(String sessionId) =>
      _request('GET', '/api/auth/mobile-session/${Uri.encodeComponent(sessionId)}');

  String buildTemplatePreviewUrl(String templateId, String brandId, {String format = 'feed'}) {
    final tok = _token.isNotEmpty ? '&token=${Uri.encodeComponent(_token)}' : '';
    return resolveUrl(
      '/api/templates/${Uri.encodeComponent(templateId)}/preview?format=$format&brandId=${Uri.encodeComponent(brandId)}$tok',
    );
  }

  String buildLivePreviewImageUrl({
    required String templateId,
    required String brandId,
    String format = 'story',
    int slideIndex = 0,
    String logoVariant = 'auto',
    double logoScale = 1.0,
    double fontScale = 1.0,
    Map<String, double> textSizes = const {},
    String colorMode = 'original',
    String colorFreq = 'per_piece',
    String colorFill = 'gradient',
    List<String> gradientColors = const [],
    int seedSalt = 0,
    int prodImgX = 50,
    int prodImgY = 24,
    int prodImgSizePct = 36,
    String prodImgFrameMode = 'framed',
    String prodImgWrapMode = 'tight',
    int prodImgBorderWidth = 6,
    int prodImgBorderRadius = 20,
    String prodImgBorderColor = '#ffffff',
    String? overrideTag,
    String? overrideHeadline,
    String? overrideAccent,
    String? overrideDetail,
    String? overrideCta,
    int? dayOffset,
    int revision = 0,
  }) {
    final qp = <String, String>{
      'format': format,
      'slideIndex': '$slideIndex',
      'brandId': brandId,
      if (dayOffset != null && dayOffset > 0) 'dayOffset': '$dayOffset',
      'logoVariant': logoVariant,
      'logoScale': logoScale.toStringAsFixed(2),
      'fontScale': fontScale.toStringAsFixed(2),
      'textSizes': jsonEncode(textSizes),
      'colorMode': colorMode,
      'colorFreq': colorFreq,
      'colorFill': colorFill,
      if (gradientColors.length >= 2) 'gradColors': gradientColors.join(','),
      'seedSalt': '$seedSalt',
      'prodImgX': '$prodImgX',
      'prodImgY': '$prodImgY',
      'prodImgSizePct': '$prodImgSizePct',
      'prodImgFrameMode': prodImgFrameMode,
      'prodImgWrapMode': prodImgWrapMode,
      'prodImgBorderWidth': '$prodImgBorderWidth',
      'prodImgBorderRadius': '$prodImgBorderRadius',
      'prodImgBorderColor': prodImgBorderColor,
      if (overrideTag != null && overrideTag.isNotEmpty) 'overrideTag': overrideTag,
      if (overrideHeadline != null && overrideHeadline.isNotEmpty) 'overrideHeadline': overrideHeadline,
      if (overrideAccent != null) 'overrideAccent': overrideAccent,
      if (overrideDetail != null && overrideDetail.isNotEmpty) 'overrideDetail': overrideDetail,
      if (overrideCta != null && overrideCta.isNotEmpty) 'overrideCta': overrideCta,
      'rev': '$revision',
      if (_token.isNotEmpty) 'token': _token,
    };
    final uri = Uri.parse(resolveUrl('/api/templates/${Uri.encodeComponent(templateId)}/preview-image'))
        .replace(queryParameters: qp);
    return uri.toString();
  }

  // ---- Marcas / Páginas ----
  Future<Map<String, dynamic>> listBrands() => _request('GET', '/api/brands');
  Future<Map<String, dynamic>> saveBrand(Map<String, dynamic> patch) =>
      _request('POST', '/api/brands', body: patch);
  Future<Map<String, dynamic>> resetBrandTab(String brandId, String tab) =>
      _request('POST', '/api/brands/${Uri.encodeComponent(brandId)}/reset-tab', body: {'tab': tab});
  Future<Map<String, dynamic>> deleteBrand(String brandId) =>
      _request('DELETE', '/api/brands/${Uri.encodeComponent(brandId)}');
  Future<Map<String, dynamic>> syncAllMetaPages(String brandId) =>
      _request('POST', '/api/brands/${Uri.encodeComponent(brandId)}/oauth/sync-pages');
  Future<Map<String, dynamic>> selectMetaPage(String brandId, String pageId) =>
      _request('POST', '/api/brands/${Uri.encodeComponent(brandId)}/oauth/select-page',
          body: {'pageId': pageId});
  Future<Map<String, dynamic>> disconnectMetaOAuth(String brandId) =>
      _request('POST', '/api/brands/${Uri.encodeComponent(brandId)}/oauth/disconnect',
          body: {'platform': 'all'});

  Future<String> getMetaOAuthStartUrl(String brandId, {bool mobileChannel = true}) async {
    final ch = mobileChannel ? 'mobile' : 'web';
    final res = await _request(
      'GET',
      '/api/oauth/facebook/start?brandId=${Uri.encodeComponent(brandId)}&channel=$ch&json=1',
    );
    return (res['url'] ?? '').toString();
  }

  // ---- Análisis de Negocio, PDFs y Logo ----
  Future<Map<String, dynamic>> analyzeBusiness({
    required String brandId,
    required String source,
    required String whatsapp,
    required bool useWeb,
    required bool usePdf,
  }) =>
      _request(
        'POST',
        '/api/analyzer',
        timeout: const Duration(seconds: 65),
        body: {
          'brandId': brandId,
          'platform': 'instagram',
          'sourceUrl': source,
          'handle': source,
          'whatsapp': whatsapp,
          'useWeb': useWeb,
          'usePdf': usePdf,
        },
      );

  Future<Map<String, dynamic>> uploadBrandPdf({
    required String brandId,
    required Uint8List bytes,
    required String fileName,
  }) =>
      _uploadMultipart(
        '/api/brands/${Uri.encodeComponent(brandId)}/pdf',
        fieldName: 'pdf',
        bytes: bytes,
        fileName: fileName,
        timeout: const Duration(seconds: 75),
      );

  Future<Map<String, dynamic>> reanalyzeBrandPdf(String brandId, String docId) =>
      _request(
        'POST',
        '/api/brands/${Uri.encodeComponent(brandId)}/pdf/${Uri.encodeComponent(docId)}/reanalyze',
        timeout: const Duration(seconds: 60),
      );

  String buildBrandPdfUrl(String brandId, String docId, {bool download = false}) {
    final qp = <String, String>{
      if (download) 'download': '1',
      if (_token.isNotEmpty) 'token': _token,
    };
    final uri = Uri.parse(resolveUrl('/api/brands/${Uri.encodeComponent(brandId)}/pdf/${Uri.encodeComponent(docId)}/download'));
    return qp.isEmpty ? uri.toString() : uri.replace(queryParameters: qp).toString();
  }

  String buildChatbotPdfUrl(String brandId, String docId, {bool download = false}) {
    final qp = <String, String>{
      if (download) 'download': '1',
      if (_token.isNotEmpty) 'token': _token,
    };
    final uri = Uri.parse(resolveUrl('/api/brands/${Uri.encodeComponent(brandId)}/chatbot/pdf/${Uri.encodeComponent(docId)}/download'));
    return qp.isEmpty ? uri.toString() : uri.replace(queryParameters: qp).toString();
  }

  Future<Map<String, dynamic>> deleteBrandPdf(String brandId, String docId) =>
      _request('DELETE', '/api/brands/${Uri.encodeComponent(brandId)}/pdf/${Uri.encodeComponent(docId)}');

  Future<Map<String, dynamic>> uploadBrandLogo({
    required String brandId,
    required Uint8List bytes,
    required String fileName,
    String variant = 'light',
  }) =>
      _uploadMultipart(
        '/api/brands/${Uri.encodeComponent(brandId)}/logo?variant=${Uri.encodeComponent(variant)}',
        fieldName: 'logo',
        bytes: bytes,
        fileName: fileName,
        fields: {'variant': variant},
      );

  Future<Map<String, dynamic>> resetBrandLogo(String brandId, {String variant = 'all'}) =>
      _request('DELETE', '/api/brands/${Uri.encodeComponent(brandId)}/logo?variant=${Uri.encodeComponent(variant)}');

  // ---- Calendario y Orden de Productos ----
  Future<Map<String, dynamic>> saveProductOrder(
    String brandId, {
    required List<dynamic> products,
    bool resetStartToday = false,
    Map<String, dynamic>? calendarConfig,
  }) =>
      _request('PUT', '/api/brands/${Uri.encodeComponent(brandId)}/products/order', body: {
        'products': products,
        if (resetStartToday) 'resetStartToday': true,
        if (calendarConfig != null) 'calendarConfig': calendarConfig,
      });

  Future<Map<String, dynamic>> autoOrganizeCalendar(String brandId) =>
      _request('POST', '/api/brands/${Uri.encodeComponent(brandId)}/calendar/auto-organize');

  Future<Map<String, dynamic>> getCalendarDayPreview(String brandId, int dayOffset) =>
      _request('GET', '/api/brands/${Uri.encodeComponent(brandId)}/calendar/day-preview?dayOffset=$dayOffset');

  Future<Map<String, dynamic>> uploadProductImage({
    required String brandId,
    required String productId,
    required Uint8List bytes,
    required String fileName,
    String folderId = '',
  }) =>
      _uploadMultipart(
        '/api/brands/${Uri.encodeComponent(brandId)}/products/${Uri.encodeComponent(productId)}/image',
        fieldName: 'image',
        bytes: bytes,
        fileName: fileName,
        fields: {
          if (folderId.isNotEmpty) 'folderId': folderId,
        },
      );

  Future<Map<String, dynamic>> assignLibraryImageToProduct(
    String brandId,
    String productId,
    String imageUrl,
  ) =>
      _request(
        'PUT',
        '/api/brands/${Uri.encodeComponent(brandId)}/products/${Uri.encodeComponent(productId)}/image',
        body: {'imageUrl': imageUrl},
      );

  Future<Map<String, dynamic>> deleteProductImage(String brandId, String productId) =>
      _request('DELETE', '/api/brands/${Uri.encodeComponent(brandId)}/products/${Uri.encodeComponent(productId)}/image');

  // ---- Biblioteca de Imágenes por Carpetas (Nivel Cuenta) ----
  Future<Map<String, dynamic>> getMediaLibrary({String folderId = 'all'}) =>
      _request('GET', '/api/media-library?folderId=${Uri.encodeComponent(folderId)}');

  Future<Map<String, dynamic>> createMediaFolder(String name) =>
      _request('POST', '/api/media-library/folders', body: {'name': name});

  Future<Map<String, dynamic>> renameMediaFolder(String folderId, String name) =>
      _request('PATCH', '/api/media-library/folders/${Uri.encodeComponent(folderId)}', body: {'name': name});

  Future<Map<String, dynamic>> deleteMediaFolder(String folderId) =>
      _request('DELETE', '/api/media-library/folders/${Uri.encodeComponent(folderId)}');

  Future<Map<String, dynamic>> uploadMediaLibraryImage({
    required Uint8List bytes,
    required String fileName,
    String folderId = '',
  }) =>
      _uploadMultipart(
        '/api/media-library/upload',
        fieldName: 'image',
        bytes: bytes,
        fileName: fileName,
        fields: {
          if (folderId.isNotEmpty) 'folderId': folderId,
        },
      );

  Future<Map<String, dynamic>> moveMediaLibraryImage(String imageId, String folderId) =>
      _request('PATCH', '/api/media-library/images/${Uri.encodeComponent(imageId)}', body: {'folderId': folderId});

  Future<Map<String, dynamic>> deleteMediaLibraryImage(String imageId) =>
      _request('DELETE', '/api/media-library/images/${Uri.encodeComponent(imageId)}');

  Future<Map<String, dynamic>> updateProductSettings(
    String brandId,
    String productId, {
    String? name,
    String? price,
    String? description,
    String? preferredTemplateId,
    Map<String, dynamic>? imageConfig,
  }) =>
      _request(
        'PATCH',
        '/api/brands/${Uri.encodeComponent(brandId)}/products/${Uri.encodeComponent(productId)}',
        body: {
          if (name != null) 'name': name,
          if (price != null) 'price': price,
          if (description != null) 'description': description,
          if (preferredTemplateId != null) 'preferredTemplateId': preferredTemplateId,
          if (imageConfig != null) 'imageConfig': imageConfig,
        },
      );

  Future<Map<String, dynamic>> saveSchedule(
    String brandId, {
    required bool enabled,
    required String time,
    required List<String> targets,
  }) =>
      _request('POST', '/api/brands/${Uri.encodeComponent(brandId)}/schedule', body: {
        'enabled': enabled,
        'time': time,
        'timezone': 'America/Santiago',
        'targets': targets,
      });

  // ---- Plantillas, Ángulos y Estilos de Reel ----
  Future<Map<String, dynamic>> listTemplates(String? brandId) => _request(
        'GET',
        brandId != null && brandId.isNotEmpty
            ? '/api/templates?brandId=${Uri.encodeComponent(brandId)}'
            : '/api/templates',
      );

  Future<Map<String, dynamic>> listContentAngles() => _request('GET', '/api/content-angles');
  Future<Map<String, dynamic>> listReelStyles() => _request('GET', '/api/reel-styles');

  Future<Map<String, dynamic>> uploadCustomTemplate({
    required String brandId,
    required String name,
    required Uint8List bytes,
    required String fileName,
  }) =>
      _uploadMultipart(
        '/api/templates/custom',
        fieldName: 'image',
        bytes: bytes,
        fileName: fileName,
        fields: {'brandId': brandId, 'name': name},
        timeout: const Duration(seconds: 60),
      );

  Future<Map<String, dynamic>> renameCustomTemplate(String templateId, String name) =>
      _request('PATCH', '/api/templates/custom/${Uri.encodeComponent(templateId)}', body: {'name': name});

  Future<Map<String, dynamic>> deleteCustomTemplate(String templateId) =>
      _request('DELETE', '/api/templates/custom/${Uri.encodeComponent(templateId)}');

  // ---- Lotes (Vistas previas / Publicación), Plantillas de Textos, Tonos y Planes ----
  Future<Map<String, dynamic>> previewBatchCopy({
    required String brandId,
    String? customTopic,
    int? productIndex,
    int? dailyStoriesProductCount,
  }) =>
      _request('POST', '/api/jobs/preview-copy', body: {
        'brandId': brandId,
        if (customTopic != null && customTopic.isNotEmpty) 'customTopic': customTopic,
        if (productIndex != null) 'productIndex': productIndex,
        if (dailyStoriesProductCount != null) 'dailyStoriesProductCount': dailyStoriesProductCount,
      });

  Future<Map<String, dynamic>> listCopyTones() => _request('GET', '/api/copy-tones');

  Future<Map<String, dynamic>> suggestBatchCopy({
    required String brandId,
    required String tone,
    String? customTopic,
    int? productIndex,
    int? dailyStoriesProductCount,
  }) =>
      _request('POST', '/api/jobs/suggest-copy', body: {
        'brandId': brandId,
        'tone': tone,
        if (customTopic != null && customTopic.isNotEmpty) 'customTopic': customTopic,
        if (productIndex != null) 'productIndex': productIndex,
        if (dailyStoriesProductCount != null) 'dailyStoriesProductCount': dailyStoriesProductCount,
      });

  Future<Map<String, dynamic>> listCopyTemplates() => _request('GET', '/api/copy-templates');

  Future<Map<String, dynamic>> saveCopyTemplate({
    required String name,
    required Map<String, dynamic> copy,
    String tone = '',
    String sourceBrandName = '',
    String overwriteId = '',
  }) =>
      _request('POST', '/api/copy-templates', body: {
        'name': name,
        'tone': tone,
        'sourceBrandName': sourceBrandName,
        if (overwriteId.isNotEmpty) 'overwriteId': overwriteId,
        'copy': copy,
      });

  Future<Map<String, dynamic>> renameCopyTemplate(String templateId, String name) =>
      _request('PATCH', '/api/copy-templates/${Uri.encodeComponent(templateId)}', body: {'name': name});

  Future<Map<String, dynamic>> deleteCopyTemplate(String templateId) =>
      _request('DELETE', '/api/copy-templates/${Uri.encodeComponent(templateId)}');

  // ---- Plantillas por Sección y Plantilla Completa de Página (a nivel cuenta) ----
  Future<Map<String, dynamic>> listPresetTemplates({String section = ''}) => _request(
        'GET',
        section.isNotEmpty
            ? '/api/preset-templates?section=${Uri.encodeComponent(section)}'
            : '/api/preset-templates',
      );

  Future<Map<String, dynamic>> savePresetTemplate({
    required String section,
    required String name,
    required String brandId,
    String sourceBrandName = '',
    String overwriteId = '',
    Map<String, dynamic>? copy,
  }) =>
      _request('POST', '/api/preset-templates', body: {
        'section': section,
        'name': name,
        'brandId': brandId,
        'sourceBrandName': sourceBrandName,
        if (overwriteId.isNotEmpty) 'overwriteId': overwriteId,
        if (copy != null && copy.isNotEmpty) 'copy': copy,
      });

  Future<Map<String, dynamic>> applyPresetTemplate(String presetId, String brandId) =>
      _request('POST', '/api/preset-templates/${Uri.encodeComponent(presetId)}/apply', body: {
        'brandId': brandId,
      });

  Future<Map<String, dynamic>> deletePresetTemplate(String presetId) =>
      _request('DELETE', '/api/preset-templates/${Uri.encodeComponent(presetId)}');

  Future<Map<String, dynamic>> uploadCustomReelVideo({
    required String brandId,
    required Uint8List bytes,
    required String fileName,
    String dateKey = '',
  }) =>
      _uploadMultipart(
        '/api/brands/${Uri.encodeComponent(brandId)}/reel-video',
        fieldName: 'video',
        bytes: bytes,
        fileName: fileName,
        fields: {
          if (dateKey.isNotEmpty) 'dateKey': dateKey,
        },
        timeout: const Duration(seconds: 90),
      );

  Future<Map<String, dynamic>> deleteCustomReelVideo(String brandId, {String dateKey = ''}) =>
      _request(
        'DELETE',
        '/api/brands/${Uri.encodeComponent(brandId)}/reel-video${dateKey.isNotEmpty ? '?dateKey=${Uri.encodeComponent(dateKey)}' : ''}',
      );

  Future<Map<String, dynamic>> runJob({
    required String brandId,
    required String mode,
    required List<String> targets,
    Map<String, dynamic>? publishMatrix,
    String? customTopic,
    int? productIndex,
    int? dayOffset,
    Map<String, dynamic>? customCopy,
  }) =>
      _request('POST', '/api/jobs/run', body: {
        'brandId': brandId,
        'mode': mode,
        'targets': targets,
        if (publishMatrix != null) 'publishMatrix': publishMatrix,
        if (customTopic != null && customTopic.isNotEmpty) 'customTopic': customTopic,
        if (productIndex != null) 'productIndex': productIndex,
        if (dayOffset != null && dayOffset > 0) 'dayOffset': dayOffset,
        if (customCopy != null && customCopy.isNotEmpty) 'customCopy': customCopy,
      });

  Future<Map<String, dynamic>> getJob(String jobId) =>
      _request('GET', '/api/jobs/${Uri.encodeComponent(jobId)}');

  Future<Map<String, dynamic>> listJobs(String brandId) =>
      _request('GET', '/api/jobs?brandId=${Uri.encodeComponent(brandId)}');

  Future<Map<String, dynamic>> getPlans() => _request('GET', '/api/plans');

  Future<Map<String, dynamic>> startCheckout(String planId, String billingType) =>
      _request('POST', '/api/plans/checkout', body: {
        'planId': planId,
        'billingType': billingType,
      });

  Future<Map<String, dynamic>> cancelSubscription() =>
      _request('POST', '/api/plans/cancel-subscription');

  // ---- Chat Bot IA (Beta) por página ----
  Future<Map<String, dynamic>> getChatbotGlobalConfig() =>
      _request('GET', '/api/chatbot/config');

  Future<Map<String, dynamic>> getBrandChatbot(String brandId) =>
      _request('GET', '/api/brands/${Uri.encodeComponent(brandId)}/chatbot');

  Future<Map<String, dynamic>> saveBrandChatbot(
    String brandId,
    Map<String, dynamic> patch,
  ) =>
      _request(
        'PUT',
        '/api/brands/${Uri.encodeComponent(brandId)}/chatbot',
        body: patch,
      );

  Future<Map<String, dynamic>> uploadChatbotPdf({
    required String brandId,
    required Uint8List bytes,
    required String fileName,
  }) =>
      _uploadMultipart(
        '/api/brands/${Uri.encodeComponent(brandId)}/chatbot/pdf',
        fieldName: 'pdf',
        bytes: bytes,
        fileName: fileName,
        timeout: const Duration(seconds: 75),
      );

  Future<Map<String, dynamic>> deleteChatbotPdf(String brandId, String docId) =>
      _request(
        'DELETE',
        '/api/brands/${Uri.encodeComponent(brandId)}/chatbot/pdf/${Uri.encodeComponent(docId)}',
      );

  Future<Map<String, dynamic>> testBrandChatbot(
    String brandId, {
    required String message,
    String channel = 'facebook',
    String mode = 'dm',
    String? threadId,
    bool reset = false,
  }) =>
      _request(
        'POST',
        '/api/brands/${Uri.encodeComponent(brandId)}/chatbot/test',
        body: {
          'message': message,
          'channel': channel,
          'mode': mode,
          if (threadId != null && threadId.isNotEmpty) 'threadId': threadId,
          if (reset) 'reset': true,
        },
        timeout: const Duration(seconds: 40),
      );

  Future<String> getChatbotOAuthStartUrl(String brandId, {bool mobileChannel = true}) async {
    final ch = mobileChannel ? 'mobile' : 'web';
    final res = await _request(
      'GET',
      '/api/brands/${Uri.encodeComponent(brandId)}/chatbot/oauth/start?json=1&channel=$ch',
    );
    return (res['url'] ?? '').toString();
  }

  // ---- Calendario: Edición completa por día y replicar estilo al mes ----
  Future<Map<String, dynamic>> saveCalendarDayPlan(
    String brandId, {
    required String dateKey,
    required int dayOffset,
    required Map<String, dynamic> dayPlan,
  }) =>
      _request(
        'PUT',
        '/api/brands/${Uri.encodeComponent(brandId)}/calendar/day-plan',
        body: {
          'dateKey': dateKey,
          'dayOffset': dayOffset,
          'dayPlan': dayPlan,
        },
      );

  Future<Map<String, dynamic>> deleteCalendarDayPlan(String brandId, String dateKey) =>
      _request(
        'DELETE',
        '/api/brands/${Uri.encodeComponent(brandId)}/calendar/day-plan/${Uri.encodeComponent(dateKey)}',
      );

  Future<Map<String, dynamic>> applyCalendarDayStyleToMonth(
    String brandId, {
    required String dateKey,
    required int dayOffset,
    required Map<String, dynamic> dayPlan,
    bool useAi = true,
    bool includeVisualDesign = true,
  }) =>
      _request(
        'POST',
        '/api/brands/${Uri.encodeComponent(brandId)}/calendar/apply-style-to-month',
        body: {
          'dateKey': dateKey,
          'dayOffset': dayOffset,
          'dayPlan': dayPlan,
          'useAi': useAi,
          'includeVisualDesign': includeVisualDesign,
        },
        timeout: const Duration(seconds: 45),
      );

  // ---- Anuncios Meta (Beta) por página ----
  Future<Map<String, dynamic>> listBrandAds(String brandId) =>
      _request('GET', '/api/brands/${Uri.encodeComponent(brandId)}/ads');

  Future<Map<String, dynamic>> saveBrandAdsConfig(String brandId, String adAccountId) =>
      _request(
        'PUT',
        '/api/brands/${Uri.encodeComponent(brandId)}/ads/config',
        body: {'adAccountId': adAccountId},
      );

  Future<Map<String, dynamic>> createBrandAd(String brandId, Map<String, dynamic> payload) =>
      _request(
        'POST',
        '/api/brands/${Uri.encodeComponent(brandId)}/ads',
        body: payload,
      );

  Future<Map<String, dynamic>> updateBrandAd(String brandId, String adId, Map<String, dynamic> patch) =>
      _request(
        'PATCH',
        '/api/brands/${Uri.encodeComponent(brandId)}/ads/${Uri.encodeComponent(adId)}',
        body: patch,
      );

  Future<Map<String, dynamic>> disconnectBrandAds(String brandId) =>
      _request('POST', '/api/brands/${Uri.encodeComponent(brandId)}/ads/disconnect');

  Future<Map<String, dynamic>> setBrandAdStatus(String brandId, String adId, String status) =>
      _request(
        'PATCH',
        '/api/brands/${Uri.encodeComponent(brandId)}/ads/${Uri.encodeComponent(adId)}/status',
        body: {'status': status},
      );

  Future<Map<String, dynamic>> deleteBrandAd(String brandId, String adId) =>
      _request(
        'DELETE',
        '/api/brands/${Uri.encodeComponent(brandId)}/ads/${Uri.encodeComponent(adId)}',
      );

  Future<String> getAdsOAuthStartUrl(String brandId, {bool mobileChannel = true}) async {
    final ch = mobileChannel ? 'mobile' : 'web';
    final res = await _request(
      'GET',
      '/api/brands/${Uri.encodeComponent(brandId)}/ads/oauth/start?json=1&channel=$ch',
    );
    return (res['url'] ?? '').toString();
  }
}
