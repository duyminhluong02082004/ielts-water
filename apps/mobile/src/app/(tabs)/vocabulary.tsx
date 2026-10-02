import * as Linking from "expo-linking";
import { Text, View } from "react-native";
import { Icon } from "../../components/Icon";
import { Button, Card, Eyebrow, Screen } from "../../components/ui";
import { WEB_BASE_URL } from "../../lib/api";
import { colors, space, type } from "../../lib/theme";

/** Vocabulary arrives on the app in MOB-08; until then this says so and opens the web library. */
export default function VocabularyScreen() {
  return (
    <Screen>
      <View style={{ gap: 4, paddingTop: space.sm }}>
        <Eyebrow>Từ vựng</Eyebrow>
        <Text style={type.title}>Sổ từ của bạn</Text>
      </View>
      <Card>
        <Text style={type.heading}>Sắp có trên app</Text>
        <Text style={type.body}>Từ bạn lưu khi học Reading, Listening và Speaking, cùng lịch ôn tập, sẽ có ở đây. Hiện bạn xem và ôn được trên web.</Text>
        <Button
          label="Mở sổ từ trên web"
          variant="secondary"
          icon={<Icon name="external" size={18} color={colors.brandStrong} />}
          onPress={() => void Linking.openURL(`${WEB_BASE_URL}/vocabulary`)}
        />
      </Card>
    </Screen>
  );
}
