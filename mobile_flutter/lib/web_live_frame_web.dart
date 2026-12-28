import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

Widget buildWebLiveFrame(String url, {required int reloadKey}) {
  final sep = url.contains('?') ? '&' : '?';
  final targetUrl = '$url${sep}_v=$reloadKey';
  return HtmlElementView.fromTagName(
    key: ValueKey('trimix-live-iframe-$reloadKey'),
    tagName: 'iframe',
    onElementCreated: (Object element) {
      final iframe = element as web.HTMLIFrameElement;
      iframe.src = targetUrl;
      iframe.style.border = 'none';
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.allow = 'clipboard-read; clipboard-write; autoplay; fullscreen';
      iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
    },
  );
}
