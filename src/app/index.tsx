import Constants from 'expo-constants';
import { StyleSheet, Text, View } from 'react-native';

// Placeholder until spec 1. Shows the name from app.json so no UI text
// lives outside the translation files.
export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text testID="app-name">{Constants.expoConfig?.name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
