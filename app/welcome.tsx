import { router } from 'expo-router';
import { Body, Button, Heading, Screen } from '@/features/_placeholders/ui';
import { en } from '@/i18n/en';

export default function Welcome() {
  return (
    <Screen>
      <Heading>{en.welcome.title}</Heading>
      <Body>{en.welcome.line1}</Body>
      <Body>{en.welcome.line2}</Body>
      <Body>{en.welcome.line3}</Body>
      <Button
        label={en.welcome.setUp}
        onPress={() => router.push({ pathname: '/gate', params: { returnTo: '/parent' } })}
      />
    </Screen>
  );
}
