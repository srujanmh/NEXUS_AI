import re
from typing import Dict, Any

class CalculatorTool:
    @staticmethod
    def calculate(expression: str) -> Dict[str, Any]:
        """
        Evaluate a simple mathematical expression securely.
        Allows only numbers, parenthesis, and basic math operators.
        """
        # Clean whitespaces
        expr = expression.replace(" ", "")

        # Allow only digits, basic operators (+ - * / . ( ) ** %)
        # Prevent any word characters (letters) except 'math' constants or functions if desired,
        # but let's keep it strictly arithmetic for safety.
        allowed_pattern = re.compile(r"^[0-9\+\-\*\/\.\(\)\%\s]*$")

        if not allowed_pattern.match(expr):
            return {
                "status": "failed",
                "result": None,
                "error": "Invalid mathematical expression. Only basic arithmetic operators are allowed."
            }

        try:
            # Safe evaluation with empty global/local namespaces
            result = eval(expr, {"__builtins__": {}}, {})
            return {
                "status": "success",
                "result": float(result),
                "error": None
            }
        except ZeroDivisionError:
            return {
                "status": "failed",
                "result": None,
                "error": "Division by zero is not allowed."
            }
        except Exception as e:
            return {
                "status": "failed",
                "result": None,
                "error": f"Evaluation error: {str(e)}"
            }
        
# Quick test
if __name__ == "__main__":
    print(CalculatorTool.calculate("2 + 2 * (10 / 5) ** 3"))
