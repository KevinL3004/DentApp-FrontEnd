import 'package:go_router/go_router.dart';

import '../../features/inicio/presentation/inicio_page.dart';

final appRouter = GoRouter(
  initialLocation: '/',
  routes: [
    GoRoute(path: '/', builder: (_, __) => const InicioPage()),
  ],
);
