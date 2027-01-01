import { Redirect } from 'expo-router';

/** Whoever isn't signed in sees the login on every page, so here is nothing to do. */
export default function LoginPage() {
  return <Redirect href="/" />;
}
