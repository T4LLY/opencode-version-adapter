// Native portable definition, intentionally independent of OVA.
export const definition = {
  id: "ova-native-tui-probe",
  methods: {
    read: {
      input: { type: "object", properties: { value: { type: "string", enum: ["alpha", "beta"] } }, required: ["value"], additionalProperties: false },
      output: {
        type: "object", properties: { value: { type: "string", enum: ["alpha", "beta"] }, generation: { type: "string" }, directory: { type: "string" } },
        required: ["value", "generation", "directory"], additionalProperties: false,
      },
    },
  },
  events: {},
};
