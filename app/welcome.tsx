import { router } from 'expo-router';
import { Body, Button, Heading, Screen } from '@/features/_placeholders/ui';
import { welcome } from '@/i18n/en';

export default function Welcome() {
  return (
    <Screen>
      <Heading>{welcome.title}</Heading>
      <Body>{welcome.line1}</Body>
      <Body>{welcome.line2}</Body>
      <Body>{welcome.line3}</Body>
      <Button
        label={welcome.setUp}
        onPress={() => router.push({ pathname: '/gate', params: { returnTo: '/parent' } })}
      />
    </Screen>
  );
}
