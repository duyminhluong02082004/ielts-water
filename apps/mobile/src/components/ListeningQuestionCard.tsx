import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { isCorrect, QUESTION_TYPE_LABEL, type ListeningItem } from "../lib/listening";
import { colors, radius, space, type } from "../lib/theme";
import { FlagButton } from "./ExamKit";
import { Icon } from "./Icon";
import { Card } from "./ui";

/**
 * One Listening question: pick an option or type into the blank; once marked,
 * the key, accepted alternatives and the explanation. Shared by the section
 * practice (MOB-05) and the timed full test (MOB-13).
 */
export function QuestionCard({
  item,
  showType,
  answer,
  submitted,
  onAnswer,
  flag,
}: {
  item: ListeningItem;
  showType: boolean;
  answer: string;
  submitted: boolean;
  onAnswer: (value: string) => void;
  /** Exam only: the flag-for-review toggle. */
  flag?: { on: boolean; toggle: () => void };
}) {
  const { question } = item;
  const correct = submitted ? isCorrect(answer, question) : null;
  // Matching and map options answer by letter: show the letter with its label. A multiple-choice option is its own text.
  const keyOption = item.kind === "options" ? item.options.find((option) => option.key === question.correctAnswer) : undefined;
  const keyLabel = keyOption && keyOption.label !== keyOption.key ? keyOption.label : undefined;

  return (
    <View style={{ gap: space.xs }}>
      {showType ? <Text style={styles.typeLabel}>{QUESTION_TYPE_LABEL[question.questionType]}</Text> : null}
      <Card style={correct === null ? undefined : { borderColor: correct ? "#a7f3d0" : "#fecdd3" }}>
        <View style={styles.questionHead}>
          <Text style={styles.number}>{question.questionNumber}</Text>
          <Text style={[type.body, { flex: 1, color: colors.text }]}>{item.prompt}</Text>
          {flag ? <FlagButton on={flag.on} onPress={flag.toggle} /> : null}
          {correct !== null ? (
            <View style={[styles.verdict, { backgroundColor: correct ? colors.successSoft : colors.dangerSoft }]}>
              <Icon name={correct ? "check" : "close"} size={16} color={correct ? colors.success : colors.danger} />
            </View>
          ) : null}
        </View>

        {item.kind === "options" ? (
          <View style={{ gap: 8 }}>
            {item.options.map((option) => {
              const selected = answer === option.key;
              const isKey = submitted && option.key === question.correctAnswer;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: submitted }}
                  disabled={submitted}
                  onPress={() => onAnswer(option.key)}
                  style={[styles.choice, selected && styles.choiceSelected, isKey && styles.choiceKey, selected && submitted && !correct && styles.choiceWrong]}
                >
                  <Text style={[styles.choiceText, selected && { fontWeight: "700", color: colors.brandInk }]}>
                    {option.key !== option.label ? `${option.key}. ${option.label}` : option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <TextInput
            value={answer}
            onChangeText={onAnswer}
            editable={!submitted}
            placeholder="Nhập câu trả lời"
            placeholderTextColor={colors.textFaint}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={`Câu trả lời câu ${question.questionNumber}`}
            style={styles.input}
          />
        )}

        {submitted ? (
          <View style={{ gap: space.xs }}>
            <Text style={styles.key}>
              Đáp án: <Text style={{ fontWeight: "800", color: colors.success }}>{keyLabel ? `${question.correctAnswer}. ${keyLabel}` : question.correctAnswer}</Text>
              {question.acceptedAnswers.length ? <Text>{`  (hoặc ${question.acceptedAnswers.join(", ")})`}</Text> : null}
              {!correct ? <Text style={{ color: colors.danger }}>{`   ·   Bạn trả lời: ${answer.trim() || "(bỏ trống)"}`}</Text> : null}
            </Text>
            {question.explanation ? <Text style={type.body}>{question.explanation}</Text> : null}
          </View>
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  typeLabel: { fontSize: 12, fontWeight: "800", color: colors.navy, paddingHorizontal: 4, paddingTop: space.xs },
  questionHead: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  number: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    textAlign: "center",
    lineHeight: 28,
    fontWeight: "800",
    color: colors.brandInk,
    backgroundColor: colors.brandSoft,
    overflow: "hidden",
  },
  verdict: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  choice: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 11, paddingHorizontal: 14, backgroundColor: colors.surface },
  choiceSelected: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  choiceKey: { borderColor: "#6ee7b7", backgroundColor: colors.successSoft },
  choiceWrong: { borderColor: "#fda4af", backgroundColor: colors.dangerSoft },
  choiceText: { fontSize: 15, lineHeight: 21, color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  key: { fontSize: 14, color: colors.textMuted },
});
