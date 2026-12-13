# Model properties in drawing title blocks

A drawing's title block fields take their values from the part or assembly the drawing shows, unless a value is typed in the drawing itself. The values are named properties (title, part number, material, mass, your own names such as Finish), not modelling variables. Global variables can still be shown through a link. Built in MöbiusCAD 1.960.0; before it, only title, part number, revision, author, material and mass came across.

## How big CAD apps do it

They use document properties, not modelling variables. Equations drive geometry; properties carry text for drawings and BOMs.

- **Custom properties:** name and value pairs kept in the part or assembly file (Description, PartNo, Material, Finish).
- **Configuration-specific properties:** the same names with a value per configuration. The configuration's value wins over the file's.
- **Linked values:** a property's value can be a link to the mass, the material or a dimension, so it updates with the model.
- **Sheet format links:** a title block cell reads `$PRPSHEET:"Description"` (from the model in a view) or `$PRP:"DrawnBy"` (the drawing's own property).
- **Which view:** a sheet setting picks the view whose model (and configuration) supplies the values; by default the first view.
- **Overrides:** a value typed in the drawing hides the model's; clearing it brings the link back.

## Where the values come from

| Source | Where you set it | Notes |
| --- | --- | --- |
| Part standard properties | Part ▸ Properties panel: Title, Part number, Description, Revision, Author | |
| Part custom properties | Same panel, Custom properties table (name, value) | Any name, e.g. Finish, Supplier |
| Configuration-specific | Same panel, table per configuration | Wins over the part's own value for views showing that configuration |
| Assembly properties | Assembly tree root ▸ Properties… | Same standard fields + custom table |
| Linked facts | Built in, no typing | Mass, Material, Volume, Density, Configuration, File name |
| Global variables | Equations | Readable by name, e.g. `$PRP:"Length"` gives the value with its unit |

A custom value may itself hold a link, for example Weight = `$PRP:"Mass"`. Links inside links are followed up to 4 levels; a loop shows the link text as typed.

## Title block fields and property names

Each field looks for these model property names, first match wins. Names ignore case, spaces and punctuation, so `Part No`, `PartNo` and `partno` are one name.

| Title block field | Model property names it reads | Built-in fallback |
| --- | --- | --- |
| Title | Title, Description | Part or assembly name |
| Number | Number, PartNumber, PartNo | File name |
| Revision | Revision, Rev | Empty |
| Material | Material | Body materials, else the part's material |
| Mass | Mass, Weight | Computed mass, kg |
| Author (drawn by) | Author, DrawnBy | Empty |
| Checked | Checked, CheckedBy | Empty |
| Approved | Approved, ApprovedBy | Empty |
| Company | Company | Empty |
| Date | Date | Empty |
| Scale, Sheet, Size, Units | Not from the model | Drawing values |

A user title block cell (Title block editor) can also be keyed to any model property by name, for example Finish.

## Variable names

Every name below can be used in a link (`$PRP:"Mass"`, `$PRPSHEET:"Finish"`), in a user title block cell keyed to a property, and in the note panel's Link to property list. Names ignore case, spaces and punctuation.

### Built in, from the model

| Name | Gives | Example |
| --- | --- | --- |
| Mass | Computed mass, or the mass override | 1.25 kg |
| Material | Body materials, else the part's material | Steel S235JR |
| Volume | Solid volume | 158,400 mm³ |
| Density | Material density | 7.85 g/cm³ |
| Configuration | Configuration the property view shows | Long |
| File name | Model file name without extension | Bracket |

### Model properties

| Name | Also accepted | Set in |
| --- | --- | --- |
| Title | | Properties panel |
| Description | | Properties panel |
| PartNumber | Number, PartNo | Properties panel |
| Revision | Rev | Properties panel |
| Author | DrawnBy | Properties panel |
| Any custom name, e.g. Finish, Supplier, Coating | | Custom properties table |
| Same custom names, per configuration | | Configuration-specific table |

### Model variables and dimensions

| Name | Gives | Example |
| --- | --- | --- |
| A global variable's name | Its value with the unit | `$PRP:"Length"` → 250 mm |
| A dimension's full name | Its value with the unit | `$PRP:"D1@Sketch1"` → 40 mm |

Angles show in degrees, plain numbers without a unit.

### Drawing fields

| Name | Also accepted | Gives |
| --- | --- | --- |
| Title | Description | Title block title |
| Number | PartNumber, PartNo | Drawing number |
| Revision | Rev | Revision |
| Material | | Material field |
| Mass | Weight | Mass field |
| Author | DrawnBy | Drawn by |
| Checked | CheckedBy | Checked by |
| Approved | ApprovedBy | Approved by |
| Company | | Company |
| Date | | Date |
| Scale | SheetScale | Sheet scale, e.g. 1:2 |
| Sheet | | Sheet number, e.g. 1/3 |
| Size | SheetFormatSize | Sheet size, e.g. A3 |
| Units | | Drawing units |

`$PRP` reads these drawing fields first, `$PRPSHEET` reads the model first (see the next section).

## Links in notes and cells

Type a link anywhere a note or title block cell takes text. The link is replaced by the value when drawn and exported.

| Link | Reads first | Then |
| --- | --- | --- |
| `$PRPSHEET:"Finish"` | The model shown in the sheet's property view | The drawing's own fields |
| `$PRP:"Author"` | The drawing's own fields | The model's properties |

The property view is a sheet setting, Properties from view, in the sheet panel. Unset means the first model view placed on the sheet. A view showing a configuration supplies that configuration's values.

An unknown name stays as typed, so a misspelt link is easy to spot on the sheet. The note panel's Link to property list offers every name the model has.

## Which value wins

For a title block field, first found wins:

1. A value typed in the drawing (sheet panel, title block fields).
2. The model's configuration-specific property, for the property view's configuration.
3. The model's own property (standard or custom) under any of the field's names.
4. The built-in fact or default (name, file name, computed mass, materials).

Clear a typed drawing value and the field shows the model's again. The field's grey placeholder always shows what the model would give.

### Examples

| Model has | Drawing shows |
| --- | --- |
| Part number P-100; configuration Long has PartNumber P-100-L; view shows Long | Number P-100-L |
| Same, view shows Default | Number P-100 |
| Custom Finish = Anodised; note `Finish: $PRPSHEET:"Finish"` | Finish: Anodised, and it follows when Finish changes |
| Assembly Title Gearbox, Number GB-1 | Title Gearbox, Number GB-1 |
| Custom Weight = `$PRP:"Mass"`; mass 0.42 kg | Mass 0.42 kg |
| Drawing title typed Bracket; part title Plate | Title Bracket |

## Where to find it in the app

- **Part:** Properties panel (part row in the tree ▸ Properties) has a Custom properties table and, with configurations, a table for the active one. The × at the end of a row removes it.
- **Assembly:** right-click the assembly's top row ▸ Properties… opens the standard fields and a Custom properties table. One undo step.
- **Drawing sheet:** with two or more model views, the sheet panel shows Properties from view. It picks the view whose part and configuration fill the fields.
- **Notes:** the property list in the note panel has a Model group; picking a name inserts `$PRPSHEET:"name"`.
- **Your own title block:** in the title block editor, a cell's Field can be Model property (`@prop`) with any property name.

## Not in this release

- BOM columns from custom properties (the BOM keeps its own columns for now).
- Writing a drawing value back into the model; a typed drawing value stays in the drawing.
- Properties per body or weldment cut list item in title blocks.
