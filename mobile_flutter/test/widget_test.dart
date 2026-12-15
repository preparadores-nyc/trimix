import 'package:flutter_test/flutter_test.dart';
import 'package:trimix_app/main.dart';

void main() {
  testWidgets('Trimix SaaS app renders navigation tabs', (WidgetTester tester) async {
    await tester.pumpWidget(const TrimixApp());
    expect(find.text('Estudio 3+1'), findsOneWidget);
    expect(find.text('Planes'), findsOneWidget);
    expect(find.text('Conectar'), findsOneWidget);
  });
}
