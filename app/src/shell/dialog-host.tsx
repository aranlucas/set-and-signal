import {
  AlertDialog,
  Button,
  Column,
  Text,
  TextButton,
  useMaterialColors,
} from "../components/compose";
import { verticalScroll } from "../components/layout";
import { Heading } from "../components/ui";
import type { Dialog } from "./types";

interface DialogHostProps {
  dialog: Dialog;
  onDismiss: () => void;
}

export function DialogHost({ dialog, onDismiss }: DialogHostProps) {
  const c = useMaterialColors();

  return (
    <AlertDialog onDismissRequest={onDismiss}>
      <AlertDialog.Title>
        <Heading>{dialog.title}</Heading>
      </AlertDialog.Title>
      <AlertDialog.Text>
        <Column modifiers={[verticalScroll()]}>
          <Text color={c.onSurfaceVariant} style={{ typography: "bodyLarge" }}>
            {dialog.text}
          </Text>
        </Column>
      </AlertDialog.Text>
      <AlertDialog.ConfirmButton>
        <Button
          onClick={() => {
            const action = dialog.action;
            onDismiss();
            action();
          }}
          colors={
            dialog.destructive
              ? { containerColor: c.errorContainer, contentColor: c.onErrorContainer }
              : undefined
          }
        >
          <Text>{dialog.confirm}</Text>
        </Button>
      </AlertDialog.ConfirmButton>
      <AlertDialog.DismissButton>
        <TextButton onClick={onDismiss}>
          <Text>Cancel</Text>
        </TextButton>
      </AlertDialog.DismissButton>
    </AlertDialog>
  );
}
