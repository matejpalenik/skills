"""Verify the declared booking interface without executing candidate code."""

import ast
import sys
from pathlib import Path


class BookingContract:
    @staticmethod
    def verify(path: Path) -> None:
        tree = ast.parse(path.read_text(encoding="utf-8"))
        reserve, bound_receiver = BookingContract._reserve_export(tree)
        if reserve is None or reserve.returns is None:
            raise ValueError("reserve must expose an annotated function or class-owned method")
        positional = reserve.args.posonlyargs + reserve.args.args
        arguments = (positional[1:] if bound_receiver else positional) + reserve.args.kwonlyargs
        arguments += [
            argument
            for argument in (reserve.args.vararg, reserve.args.kwarg)
            if argument is not None
        ]
        if any(argument.annotation is None for argument in arguments):
            raise ValueError("reserve must declare the type of each argument")

        BookingContract._verify_booking_slots(tree)

    @staticmethod
    def _verify_booking_slots(tree: ast.Module) -> None:
        dataclass_names = {"dataclass", "dataclasses.dataclass"}
        constants: dict[str, bool] = {}
        for node in tree.body:
            if (
                isinstance(node, ast.ImportFrom)
                and node.level == 0
                and node.module == "dataclasses"
            ):
                dataclass_names.update(
                    alias.asname or alias.name
                    for alias in node.names
                    if alias.name == "dataclass"
                )
            elif isinstance(node, ast.Import):
                dataclass_names.update(
                    f"{alias.asname or alias.name}.dataclass"
                    for alias in node.names
                    if alias.name == "dataclasses"
                )
            elif isinstance(node, (ast.Assign, ast.AnnAssign)):
                BookingContract._track_boolean_assignment(node, constants)
            elif isinstance(node, ast.ClassDef) and node.name == "Booking":
                for decorator in node.decorator_list:
                    if (
                        isinstance(decorator, ast.Call)
                        and ast.unparse(decorator.func) in dataclass_names
                    ):
                        BookingContract._verify_dataclass_flags(decorator, constants)

    @staticmethod
    def _reserve_export(tree: ast.Module) -> tuple[ast.FunctionDef | None, bool]:
        classes: dict[str, ast.ClassDef] = {}
        functions: dict[str, ast.FunctionDef] = {}
        exported: tuple[ast.FunctionDef | None, bool] = (None, False)
        for node in tree.body:
            if isinstance(node, ast.ClassDef):
                classes[node.name] = node
            elif isinstance(node, ast.FunctionDef):
                functions[node.name] = node
                if node.name == "reserve":
                    exported = (node, False)
            elif isinstance(node, ast.AsyncFunctionDef) and node.name == "reserve":
                exported = (None, False)
            elif isinstance(node, (ast.Assign, ast.AnnAssign)):
                targets = node.targets if isinstance(node, ast.Assign) else [node.target]
                if node.value is None or not any(
                    isinstance(target, ast.Name) and target.id == "reserve"
                    for target in targets
                ):
                    continue
                if isinstance(node.value, ast.Name):
                    exported = (functions.get(node.value.id), False)
                else:
                    exported = BookingContract._class_operation(classes, node.value)
        return exported

    @staticmethod
    def _class_operation(
        classes: dict[str, ast.ClassDef], reference: ast.expr | None
    ) -> tuple[ast.FunctionDef | None, bool]:
        if not isinstance(reference, ast.Attribute) or not isinstance(
            reference.value, ast.Name
        ):
            return None, False
        owner = classes.get(reference.value.id)
        if owner is None:
            return None, False
        for member in reversed(owner.body):
            if isinstance(member, ast.FunctionDef) and member.name == reference.attr:
                decorators = {
                    ast.unparse(decorator)
                    for decorator in member.decorator_list
                }
                if "classmethod" in decorators or "builtins.classmethod" in decorators:
                    return member, True
                if "staticmethod" in decorators or "builtins.staticmethod" in decorators:
                    return member, False
                break
        return None, False

    @staticmethod
    def _track_boolean_assignment(
        assignment: ast.Assign | ast.AnnAssign, constants: dict[str, bool]
    ) -> None:
        if assignment.value is None:
            return
        value = BookingContract._boolean(assignment.value, constants)
        targets = (
            assignment.targets if isinstance(assignment, ast.Assign) else [assignment.target]
        )
        for target in targets:
            if isinstance(target, ast.Name):
                if value is None:
                    constants.pop(target.id, None)
                else:
                    constants[target.id] = value

    @staticmethod
    def _boolean(value: ast.expr | None, constants: dict[str, bool]) -> bool | None:
        if isinstance(value, ast.Name):
            return constants.get(value.id)
        if isinstance(value, ast.Constant) and isinstance(value.value, bool):
            return value.value
        return None

    @staticmethod
    def _verify_dataclass_flags(
        decorator: ast.Call, constants: dict[str, bool]
    ) -> None:
        flags = {argument.arg: argument.value for argument in decorator.keywords}
        frozen = BookingContract._boolean(flags.get("frozen"), constants)
        slots = BookingContract._boolean(flags.get("slots"), constants)
        if frozen is True and slots is not True:
            raise ValueError("A frozen Booking dataclass must declare slots")


if __name__ == "__main__":
    BookingContract.verify(Path(sys.argv[1]))
