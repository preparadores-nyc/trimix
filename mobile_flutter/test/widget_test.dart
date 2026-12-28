import 'package:flutter_test/flutter_test.dart';
import 'package:trimix_app/main.dart';

void main() {
  testWidgets('Trimix 100% Native iPhone/Android app renders 5 native tabs cleanly', (WidgetTester tester) async {
    await tester.pumpWidget(const TrimixApp(offlineTestMode: true));
    await tester.pumpAndSettle();

    expect(find.text('Conectar'), findsWidgets);
    expect(find.text('Negocio'), findsOneWidget);
    expect(find.text('Temas'), findsOneWidget);
    expect(find.text('Diseño'), findsOneWidget);
    expect(find.text('Publicar'), findsOneWidget);
    expect(find.text('Conecta tus redes'), findsOneWidget);
  });
}
