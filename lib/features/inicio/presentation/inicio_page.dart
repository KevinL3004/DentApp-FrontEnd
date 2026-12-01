import 'package:flutter/material.dart';

/// Página de inicio de la web. Por ahora solo el marco.
class InicioPage extends StatelessWidget {
  const InicioPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('DentApp')),
      body: const Center(child: Text('DentApp web')),
    );
  }
}
