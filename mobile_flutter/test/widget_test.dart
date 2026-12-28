import 'package:flutter_test/flutter_test.dart';
import 'package:trimix_app/main.dart';

void main() {
  testWidgets('Trimix Live app shell renders cleanly without errors', (WidgetTester tester) async {
    await tester.pumpWidget(const TrimixApp(disableWebView: true));
    expect(find.text('Trimix'), findsOneWidget);
    expect(find.text('Abrir Trimix Live'), findsOneWidget);
  });
}
