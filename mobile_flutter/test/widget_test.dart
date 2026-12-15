import 'package:flutter_test/flutter_test.dart';
import 'package:trimix_app/main.dart';

void main() {
  testWidgets('Trimix app renders header', (WidgetTester tester) async {
    await tester.pumpWidget(const TrimixApp());
    expect(find.text('Trimix'), findsOneWidget);
  });
}
