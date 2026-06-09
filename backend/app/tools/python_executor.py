import sys
import io
import contextlib
import traceback
from typing import Dict, Any


class PythonExecutor:
    @staticmethod
    def execute(code: str) -> Dict[str, Any]:
        """
        Execute python code in a sandbox environment and return stdout, stderr, and result/exceptions.
        """
        stdout_buffer = io.StringIO()
        stderr_buffer = io.StringIO()

        # Define sandbox namespace
        local_namespace = {}
        global_namespace = {"__builtins__": __builtins__, "print": print}

        # Override standard streams
        with contextlib.redirect_stdout(stdout_buffer), contextlib.redirect_stderr(
            stderr_buffer
        ):
            try:
                # Compile code
                compiled_code = compile(code, "<sandbox>", "exec")
                # Execute compiled code
                exec(compiled_code, global_namespace, local_namespace)
                exception = None
                status = "success"
            except Exception as e:
                # Capture traceback
                traceback.print_exc(file=stderr_buffer)
                exception = str(e)
                status = "failed"

        stdout = stdout_buffer.getvalue()
        stderr = stderr_buffer.getvalue()

        return {
            "status": status,
            "stdout": stdout,
            "stderr": stderr,
            "exception": exception,
            "variables": {
                k: str(v) for k, v in local_namespace.items() if not k.startswith("__")
            },
        }
