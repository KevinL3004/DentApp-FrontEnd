import 'package:dentapp_web/app.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('abre en el inicio', (tester) async {
    await tester.pumpWidget(const DentApp());
    await tester.pumpAndSettle();
    expect(find.text('DentApp web'), findsOneWidget);
  });
}
