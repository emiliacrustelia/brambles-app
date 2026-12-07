// Placeholder screen for routes not built yet (step 01). Replaced screen by screen from step 03 on.
import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

export type RouteStubProps = {
  /** The expo-router path pattern, for example `/child/[profileId]/results/[gameId]`. */
  route: string;
  children?: ReactNode;
};

export function RouteStub({ route, children }: RouteStubProps) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.route}>
        {route}
      </Text>
      <Text style={styles.note}>Placeholder screen</Text>
      {children}
      {route !== '/' ? (
        <Link href="/" style={styles.link}>
          Back to the route list
        </Link>
      ) : null}
    </ScrollView>
  );
}

export function StubLinks({ hrefs }: { hrefs: readonly string[] }) {
  return (
    <View style={styles.list}>
      {hrefs.map((href) => (
        <Link key={href} href={href as never} style={styles.link}>
          {href}
        </Link>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  route: { fontSize: 20, fontWeight: '600', color: '#1a1a1a' },
  note: { fontSize: 14, color: '#4a4a4a' },
  list: { gap: 4, marginTop: 8 },
  link: { fontSize: 16, color: '#1a4f8a', paddingVertical: 8 },
});
