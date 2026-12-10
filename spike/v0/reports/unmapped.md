# Extractor report

Generated from `@mantine/core` 9.9.0. Re-run with `npm run extract`.

## Prop types the extractor cannot map yet

| Kind | Count | Examples |
| --- | ---: | --- |
| opaque-object | 21 | `Button.loaderProps`, `TextInput.wrapperProps`, `TextInput.labelProps`, `TextInput.descriptionProps` |
| callback | 10 | `TextInput.inputContainer`, `Select.onChange`, `Select.onClear`, `Select.onSearchChange` |
| template-literal | 2 | `TextInput.autoComplete`, `Select.autoComplete` |

## Per component

| Component | Props kept | Unmapped | Inherited props left out |
| --- | ---: | ---: | --- |
| Stack | 7 | 0 | HTML attributes (@types/react): 276, MantineStyleProps: 54, BoxProps: 7, StylesApiProps: 5, data-* / __internal: 2 |
| Group | 10 | 0 | HTML attributes (@types/react): 276, MantineStyleProps: 54, BoxProps: 7, StylesApiProps: 5, data-* / __internal: 2 |
| Card | 7 | 0 | MantineStyleProps: 54, BoxProps: 7, StylesApiProps: 5, data-* / __internal: 2 |
| Title | 8 | 0 | HTML attributes (@types/react): 275, MantineStyleProps: 54, BoxProps: 7, StylesApiProps: 5, data-* / __internal: 2 |
| Text | 10 | 0 | MantineStyleProps: 54, BoxProps: 7, StylesApiProps: 5, data-* / __internal: 3 |
| Badge | 11 | 0 | MantineStyleProps: 54, BoxProps: 7, StylesApiProps: 5, data-* / __internal: 2 |
| Button | 14 | 1 | MantineStyleProps: 54, BoxProps: 7, StylesApiProps: 5, data-* / __internal: 3 |
| TextInput | 41 | 10 | HTML attributes (@types/react): 296, MantineStyleProps: 54, data-* / __internal: 8, BoxProps: 7, StylesApiProps: 5 |
| Select | 67 | 22 | HTML attributes (@types/react): 295, MantineStyleProps: 54, data-* / __internal: 8, BoxProps: 7, StylesApiProps: 5 |
| Table | 20 | 0 | HTML attributes (@types/react): 285, MantineStyleProps: 54, BoxProps: 7, StylesApiProps: 5, data-* / __internal: 2 |

## Every unmapped prop

| Component | Prop | Kind | TypeScript type |
| --- | --- | --- | --- |
| Button | `loaderProps` | opaque-object | `LoaderProps` |
| TextInput | `wrapperProps` | opaque-object | `WrapperProps` |
| TextInput | `labelProps` | opaque-object | `InputLabelProps & DataAttributes & PlaceholderPolymorphicProps` |
| TextInput | `descriptionProps` | opaque-object | `InputDescriptionProps & DataAttributes & PlaceholderPolymorphicProps` |
| TextInput | `errorProps` | opaque-object | `InputErrorProps & DataAttributes & PlaceholderPolymorphicProps` |
| TextInput | `successProps` | opaque-object | `InputSuccessProps & DataAttributes & PlaceholderPolymorphicProps` |
| TextInput | `inputContainer` | callback | `((children: ReactNode) => ReactNode) \| undefined` |
| TextInput | `leftSectionProps` | opaque-object | `DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement>` |
| TextInput | `rightSectionProps` | opaque-object | `DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement>` |
| TextInput | `loaderProps` | opaque-object | `LoaderProps` |
| TextInput | `autoComplete` | template-literal | `HTMLInputAutoCompleteAttribute \| undefined` |
| Select | `onChange` | callback | `((value: string \| null, option: ComboboxItem<string> \| null) => void) \| undefined` |
| Select | `onClear` | callback | `(() => void) \| undefined` |
| Select | `onSearchChange` | callback | `((value: string) => void) \| undefined` |
| Select | `clearButtonProps` | opaque-object | `InputClearButtonProps` |
| Select | `hiddenInputProps` | opaque-object | `Omit<DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>, "value">` |
| Select | `renderOption` | callback | `((item: ComboboxLikeRenderOptionInput<ComboboxItem<string>>) => ReactNode) \| undefined` |
| Select | `scrollAreaProps` | opaque-object | `ScrollAreaProps` |
| Select | `wrapperProps` | opaque-object | `WrapperProps` |
| Select | `labelProps` | opaque-object | `InputLabelProps & DataAttributes & PlaceholderPolymorphicProps` |
| Select | `descriptionProps` | opaque-object | `InputDescriptionProps & DataAttributes & PlaceholderPolymorphicProps` |
| Select | `errorProps` | opaque-object | `InputErrorProps & DataAttributes & PlaceholderPolymorphicProps` |
| Select | `successProps` | opaque-object | `InputSuccessProps & DataAttributes & PlaceholderPolymorphicProps` |
| Select | `inputContainer` | callback | `((children: ReactNode) => ReactNode) \| undefined` |
| Select | `leftSectionProps` | opaque-object | `DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement>` |
| Select | `rightSectionProps` | opaque-object | `DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement>` |
| Select | `loaderProps` | opaque-object | `LoaderProps` |
| Select | `onDropdownOpen` | callback | `(() => void) \| undefined` |
| Select | `onDropdownClose` | callback | `(() => void) \| undefined` |
| Select | `onOptionSubmit` | callback | `((value: string) => void) \| undefined` |
| Select | `comboboxProps` | opaque-object | `ComboboxProps` |
| Select | `filter` | callback | `OptionsFilter<string> \| undefined` |
| Select | `autoComplete` | template-literal | `HTMLInputAutoCompleteAttribute \| undefined` |
