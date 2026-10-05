import * as Linking from "expo-linking";
import { router, type Href } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Icon } from "../../components/Icon";
import { Button, Card, Eyebrow, Notice, Screen } from "../../components/ui";
import { WEB_BASE_URL } from "../../lib/api";
import { SKILLS, type SkillId } from "../../lib/skills";
import { colors, radius, space, type } from "../../lib/theme";

/** Skills whose lessons run on the app itself (MOB-04 onwards). */
const ON_APP: Partial<Record<SkillId, Href>> = { READING: "/reading", LISTENING: "/listening", WRITING: "/writing" };

/**
 * The four skills. Each lesson flow is being brought to the app one skill at
 * a time (MOB-04 onwards); until a skill lands here, its card says so plainly
 * and opens the same lessons on the website — same account, same progress.
 */
export default function PracticeScreen() {
  return (
    <Screen>
      <View style={{ gap: 4, paddingTop: space.sm }}>
        <Eyebrow>Luyện tập</Eyebrow>
        <Text style={type.title}>Chọn kỹ năng</Text>
      </View>
      <Notice>Reading, Listening và Writing đã luyện được ngay trên app. Speaking đang được đưa vào — trong lúc chờ, mở trên web: cùng tài khoản, tiến độ được tính chung.</Notice>
      {SKILLS.map((skill) => {
        const onApp = ON_APP[skill.id];
        return (
        <Card key={skill.id}>
          <View style={styles.row}>
            <View style={[styles.icon, { backgroundColor: skill.tint }]}>
              <Icon name={skill.icon} color={colors.navy} size={24} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.heading}>{skill.label}</Text>
              <Text style={[styles.soon, onApp && styles.ready]}>{onApp ? "Luyện ngay trên app" : "Sắp có trên app"}</Text>
            </View>
          </View>
          <Text style={type.body}>{skill.description}</Text>
          {onApp ? (
            <Button label={`Luyện ${skill.label}`} onPress={() => router.push(onApp)} />
          ) : (
            <Button
              label="Mở trên web"
              variant="secondary"
              icon={<Icon name="external" size={18} color={colors.brandStrong} />}
              onPress={() => void Linking.openURL(`${WEB_BASE_URL}${skill.webPath}`)}
            />
          )}
        </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  icon: { width: 46, height: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  soon: { fontSize: 12, fontWeight: "700", color: colors.textFaint },
  ready: { color: colors.success },
});
