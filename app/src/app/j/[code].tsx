// https://<site>/j/<code> inside the app (web build and Android app links): our own library's board.
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function InviteLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={{ pathname: '/join', params: { c: code } }} />;
}
